import type { Player, Team } from './types'

export interface MatchEvent {
  minute: number
  type: 'goal' | 'chance' | 'yellow' | 'sub' | 'tactic'
  team: 'home' | 'away'
  text: string
  scorerId?: string
  scorerName?: string
  assistId?: string
  assistName?: string
  /** The player a 'yellow' event happened to (goals/assists use scorerId/assistId instead).
   * For 'chance' events, this is the shooter. */
  playerId?: string
  playerName?: string
  /** The goalkeeper who made the save — only set for a saved-shot 'chance' event. */
  keeperId?: string
  keeperName?: string
  /** Running score right after this goal — only set for type: 'goal' events. */
  homeGoalsAfter?: number
  awayGoalsAfter?: number
}

export interface MatchStats {
  possession: { home: number; away: number }
  shots: { home: number; away: number }
  shotsOnTarget: { home: number; away: number }
  passes: { home: number; away: number }
}

export interface MatchResult {
  events: MatchEvent[]
  homeGoals: number
  awayGoals: number
  stats: MatchStats
}

const ATTACK_POSITIONS = new Set(['ST', 'LW', 'RW', 'CAM', 'LM', 'RM', 'CM'])
const DEFENSE_POSITIONS = new Set(['GK', 'CB', 'LB', 'RB', 'CDM', 'LWB', 'RWB', 'CM'])

const NEUTRAL_AVG_Y = 50
const SHAPE_SCALE = 0.5
const SHAPE_MAX = 8

export function computeShapeDelta(outfieldYs: number[]): number {
  if (outfieldYs.length === 0) return 0
  const avgY = outfieldYs.reduce((s, y) => s + y, 0) / outfieldYs.length
  const raw = (NEUTRAL_AVG_Y - avgY) * SHAPE_SCALE
  return clamp(raw, -SHAPE_MAX, SHAPE_MAX)
}

const NEUTRAL_SPREAD = 20
const WIDTH_SCALE = 0.4
const WIDTH_MAX = 6

export function computeWidthDelta(outfieldXs: number[]): number {
  if (outfieldXs.length === 0) return 0
  const avgSpread = outfieldXs.reduce((s, x) => s + Math.abs(x - 50), 0) / outfieldXs.length
  const raw = (avgSpread - NEUTRAL_SPREAD) * WIDTH_SCALE
  return clamp(raw, -WIDTH_MAX, WIDTH_MAX)
}

export const SHAPE_DELTA_RANGE = SHAPE_MAX
export const WIDTH_DELTA_RANGE = WIDTH_MAX

// Inverse helpers: given a target delta, what average Y / X-spread would produce it.
// Used to programmatically reposition a formation to match a slider value.
export function shapeDeltaToAvgY(delta: number): number {
  return NEUTRAL_AVG_Y - delta / SHAPE_SCALE
}

export function widthDeltaToAvgSpread(delta: number): number {
  return NEUTRAL_SPREAD + delta / WIDTH_SCALE
}

export type PressLevel = 'low' | 'medium' | 'high'

function pressDelta(level: PressLevel): { awayAttack: number; homeDefense: number; yellowMultiplier: number } {
  if (level === 'high') return { awayAttack: -5, homeDefense: -3, yellowMultiplier: 2.2 }
  if (level === 'low') return { awayAttack: 2, homeDefense: 2, yellowMultiplier: 0.6 }
  return { awayAttack: 0, homeDefense: 0, yellowMultiplier: 1 }
}

export type TacticStyle = 'possession' | 'balanced' | 'counter'

function styleDelta(
  style: TacticStyle,
  home: { attack: number; defense: number },
  away: { attack: number; defense: number },
): { attack: number; defense: number } {
  if (style === 'possession') return { attack: 3, defense: -1 }
  if (style === 'counter') {
    const underdog = away.attack + away.defense - (home.attack + home.defense)
    if (underdog > 0) return { attack: clamp(underdog * 0.3 + 3, 0, 8), defense: 4 }
    return { attack: -4, defense: 2 }
  }
  return { attack: 0, defense: 0 }
}

export function computeRating(lineup: Player[]) {
  const attackers = lineup.filter((p) => ATTACK_POSITIONS.has(p.position))
  const defenders = lineup.filter((p) => DEFENSE_POSITIONS.has(p.position))

  const avg = (players: Player[], fn: (p: Player) => number) =>
    players.length === 0 ? 50 : players.reduce((sum, p) => sum + fn(p), 0) / players.length

  const attack = avg(attackers, (p) => p.stats.shooting * 0.6 + p.stats.pace * 0.4) * (lineup.reduce((s, p) => s + p.condition, 0) / lineup.length / 100)
  const defense = avg(defenders, (p) => p.stats.defense * 0.7 + p.stats.stamina * 0.3)

  return { attack, defense }
}

export interface PlayerRating {
  id: string
  name: string
  position: string
  number: number
  team: 'home' | 'away'
  rating: number
}

const RATING_BASE_MIN = 5.8
const RATING_BASE_MAX = 7.3
const RATING_GOAL_BONUS = 0.9
const RATING_ASSIST_BONUS = 0.5
const RATING_CARD_PENALTY = 0.35
const RATING_SHOT_ON_TARGET_BONUS = 0.14
const RATING_SHOT_OFF_TARGET_BONUS = 0.04
const RATING_SAVE_BONUS = 0.16
const RATING_TEAM_MOMENTUM_PER_GOAL = 0.12
const RATING_TEAM_MOMENTUM_CAP = 0.4
const RATING_CLEAN_SHEET_BONUS_GK = 0.3
const RATING_CLEAN_SHEET_BONUS_DEF = 0.15
const RATING_CONCEDED_PENALTY_GK = 0.15
const RATING_CONCEDED_PENALTY_DEF = 0.08

const BACK_LINE_POSITIONS = new Set(['GK', 'CB', 'LB', 'RB', 'LWB', 'RWB'])

function baseRatingFor(p: Player): number {
  const overall = (p.stats.pace + p.stats.shooting + p.stats.passing + p.stats.stamina + p.stats.defense) / 5
  const scaled = RATING_BASE_MIN + ((overall - 40) / 50) * (RATING_BASE_MAX - RATING_BASE_MIN)
  return clamp(scaled, RATING_BASE_MIN, RATING_BASE_MAX)
}

// Live "who's playing well right now" read, derived from base squad quality plus
// this match's actual events — not part of the simulation itself, purely a
// presentation-facing summary of the same lineup + log data the UI already has.
// Beyond goals/assists/cards, this also credits shots (on/off target), keeper
// saves, and team-level context (score margin, clean sheets, goals conceded)
// so ratings move even for players who haven't directly scored.
export function computePlayerRatings(homeRoster: Player[], awayRoster: Player[], log: MatchEvent[]): PlayerRating[] {
  const byId = new Map<string, PlayerRating>()
  for (const p of homeRoster) {
    byId.set(p.id, { id: p.id, name: p.name, position: p.position, number: p.number, team: 'home', rating: baseRatingFor(p) })
  }
  for (const p of awayRoster) {
    byId.set(p.id, { id: p.id, name: p.name, position: p.position, number: p.number, team: 'away', rating: baseRatingFor(p) })
  }

  let homeGoals = 0
  let awayGoals = 0

  for (const e of log) {
    if (e.type === 'goal') {
      if (e.team === 'home') homeGoals++
      else awayGoals++
      const scorer = e.scorerId ? byId.get(e.scorerId) : undefined
      if (scorer) scorer.rating += RATING_GOAL_BONUS
      const assist = e.assistId ? byId.get(e.assistId) : undefined
      if (assist) assist.rating += RATING_ASSIST_BONUS
    } else if (e.type === 'yellow') {
      const carded = e.playerId ? byId.get(e.playerId) : undefined
      if (carded) carded.rating -= RATING_CARD_PENALTY
    } else if (e.type === 'chance') {
      const shooter = e.playerId ? byId.get(e.playerId) : undefined
      if (shooter) {
        shooter.rating += e.keeperId ? RATING_SHOT_ON_TARGET_BONUS : RATING_SHOT_OFF_TARGET_BONUS
      }
      const keeper = e.keeperId ? byId.get(e.keeperId) : undefined
      if (keeper) keeper.rating += RATING_SAVE_BONUS
    }
  }

  const homeMomentum = clamp(
    (homeGoals - awayGoals) * RATING_TEAM_MOMENTUM_PER_GOAL,
    -RATING_TEAM_MOMENTUM_CAP,
    RATING_TEAM_MOMENTUM_CAP,
  )

  for (const r of byId.values()) {
    r.rating += r.team === 'home' ? homeMomentum : -homeMomentum

    if (BACK_LINE_POSITIONS.has(r.position)) {
      const conceded = r.team === 'home' ? awayGoals : homeGoals
      const isKeeper = r.position === 'GK'
      if (conceded === 0) {
        r.rating += isKeeper ? RATING_CLEAN_SHEET_BONUS_GK : RATING_CLEAN_SHEET_BONUS_DEF
      } else if (conceded >= 2) {
        r.rating -= (conceded - 1) * (isKeeper ? RATING_CONCEDED_PENALTY_GK : RATING_CONCEDED_PENALTY_DEF)
      }
    }
  }

  return Array.from(byId.values()).map((r) => ({ ...r, rating: clamp(Math.round(r.rating * 10) / 10, 4, 10) }))
}

export function ratingTier(rating: number): string {
  if (rating >= 7.5) return 'high'
  if (rating < 6) return 'low'
  return ''
}

const CONDITION_DECAY_PER_MIN = 0.35
const CONDITION_FLOOR = 20

// Fresh substitutes shouldn't inherit the fatigue of the player they replaced —
// their clock starts at the minute they actually entered the pitch.
export function minutesPlayedFor(playerId: string, currentMinute: number, log: MatchEvent[]): number {
  const subEvent = log.find((e) => e.type === 'sub' && e.playerId === playerId)
  const enteredAt = subEvent ? subEvent.minute : 0
  return Math.max(0, currentMinute - enteredAt)
}

export function liveConditionFor(player: Player, currentMinute: number, log: MatchEvent[]): number {
  const minutesPlayed = minutesPlayedFor(player.id, currentMinute, log)
  return Math.max(CONDITION_FLOOR, Math.round(player.condition - minutesPlayed * CONDITION_DECAY_PER_MIN))
}

export function conditionTier(condition: number): string {
  if (condition >= 70) return 'high'
  if (condition < 45) return 'low'
  return ''
}

export interface TournamentOdds {
  ro8: number
  sf: number
  final: number
  champion: number
}

function playBracketRound(
  bracket: Team[],
  userTeamId: string,
  winProb: (a: string, b: string) => number,
): { next: Team[]; userWon: boolean } {
  const next: Team[] = []
  let userWon = false
  for (let i = 0; i < bracket.length; i += 2) {
    const a = bracket[i]
    const b = bracket[i + 1]
    const winner = Math.random() < winProb(a.id, b.id) ? a : b
    next.push(winner)
    if (a.id === userTeamId || b.id === userTeamId) userWon = winner.id === userTeamId
  }
  return { next, userWon }
}

// Rough pre-tournament odds for the team-select screen: a lightweight Monte Carlo
// over random group draws + a random bracket, using squad rating (not the actual
// match engine) to resolve each fixture. Purely a flavor estimate shown before any
// group/opponent is known — not tied to the real simulateMatch outcomes.
export function computeTournamentOdds(teams: Team[], userTeamId: string, trials = 3000): TournamentOdds {
  const strengthById = new Map(
    teams.map((t) => {
      const r = computeRating(t.players.slice(0, 11))
      return [t.id, r.attack + r.defense] as const
    }),
  )
  const winProb = (aId: string, bId: string) => {
    const diff = strengthById.get(aId)! - strengthById.get(bId)!
    return 1 / (1 + Math.pow(10, -diff / 24))
  }

  let ro8 = 0
  let sf = 0
  let final = 0
  let champion = 0

  for (let t = 0; t < trials; t++) {
    const shuffled = teams.slice().sort(() => Math.random() - 0.5)
    const groups: Team[][] = [[], [], [], []]
    shuffled.forEach((team, i) => groups[i % 4].push(team))

    const survivors: Team[] = []
    for (const g of groups) {
      const points = new Map(g.map((tm) => [tm.id, 0]))
      for (let i = 0; i < g.length; i++) {
        for (let j = i + 1; j < g.length; j++) {
          const a = g[i]
          const b = g[j]
          const p = winProb(a.id, b.id)
          const roll = Math.random()
          const drawChance = 0.24
          if (roll < drawChance) {
            points.set(a.id, points.get(a.id)! + 1)
            points.set(b.id, points.get(b.id)! + 1)
          } else if (roll < drawChance + (1 - drawChance) * p) {
            points.set(a.id, points.get(a.id)! + 3)
          } else {
            points.set(b.id, points.get(b.id)! + 3)
          }
        }
      }
      const ranked = g
        .slice()
        .sort((a, b) => points.get(b.id)! - points.get(a.id)! || strengthById.get(b.id)! - strengthById.get(a.id)!)
      survivors.push(ranked[0], ranked[1])
    }

    if (!survivors.some((tm) => tm.id === userTeamId)) continue
    ro8++

    let bracket = survivors.slice().sort(() => Math.random() - 0.5)
    let round = playBracketRound(bracket, userTeamId, winProb)
    if (!round.userWon) continue
    sf++
    bracket = round.next
    round = playBracketRound(bracket, userTeamId, winProb)
    if (!round.userWon) continue
    final++
    bracket = round.next
    round = playBracketRound(bracket, userTeamId, winProb)
    if (round.userWon) champion++
  }

  return {
    ro8: (ro8 / trials) * 100,
    sf: (sf / trials) * 100,
    final: (final / trials) * 100,
    champion: (champion / trials) * 100,
  }
}

function pickAttacker(lineup: Player[]): Player {
  const attackers = lineup.filter((p) => ATTACK_POSITIONS.has(p.position))
  const pool = attackers.length > 0 ? attackers : lineup
  return pool[Math.floor(Math.random() * pool.length)]
}

const ASSIST_WEIGHT_POSITIONS = new Set(['CAM', 'CM', 'LW', 'RW', 'ST'])

function pickAssist(lineup: Player[], scorerId: string): Player | null {
  if (Math.random() > 0.72) return null
  const candidates = lineup.filter((p) => p.id !== scorerId)
  if (candidates.length === 0) return null
  const weighted = candidates.filter((p) => ASSIST_WEIGHT_POSITIONS.has(p.position))
  const pool = weighted.length > 0 && Math.random() < 0.75 ? weighted : candidates
  return pool[Math.floor(Math.random() * pool.length)]
}

const CHANCE_TEXTS = ['좋은 기회를 만들었지만 빗나갔습니다', '크로스가 걷혔습니다', '슈팅이 크게 빗나갔습니다']

const CARD_WEIGHT_POSITIONS = new Set(['CB', 'CDM', 'LB', 'RB', 'LWB', 'RWB'])

function pickCardedPlayer(lineup: Player[]): Player {
  const weighted = lineup.filter((p) => CARD_WEIGHT_POSITIONS.has(p.position))
  const pool = weighted.length > 0 && Math.random() < 0.75 ? weighted : lineup
  return pool[Math.floor(Math.random() * pool.length)]
}

function avgStat(players: Player[], fn: (p: Player) => number): number {
  if (players.length === 0) return 50
  return players.reduce((sum, p) => sum + fn(p), 0) / players.length
}

function pickGoalkeeper(lineup: Player[]): Player {
  return lineup.find((p) => p.position === 'GK') ?? lineup[lineup.length - 1]
}

const DUEL_DEFENDER_POSITIONS = new Set(['CB', 'CDM', 'LB', 'RB', 'LWB', 'RWB'])

function pickFacingDefender(lineup: Player[]): Player {
  const weighted = lineup.filter((p) => DUEL_DEFENDER_POSITIONS.has(p.position))
  const pool = weighted.length > 0 ? weighted : lineup
  return pool[Math.floor(Math.random() * pool.length)]
}

// Possession-driven simulation: each minute the team currently "holding the ball"
// either builds up a chance (resolved as an individual shooter-vs-defender-vs-keeper
// duel, not a flat team-wide roll), keeps the ball, or turns it over — so momentum
// streaks and the match stats (possession/shots/passes) fall out of the sim itself
// instead of being separately faked for display.
export function simulateMatch(
  homeLineup: Player[],
  awayLineup: Player[],
  homeModifier = 0,
  startMinute = 1,
  endMinute = 90,
  homeShapeDelta = 0,
  homeStyle: TacticStyle = 'balanced',
  homeWidthDelta = 0,
  homePress: PressLevel = 'medium',
): MatchResult {
  const home = computeRating(homeLineup)
  home.attack += homeModifier + homeShapeDelta + homeWidthDelta
  home.defense += homeModifier - homeShapeDelta - homeWidthDelta
  const away = computeRating(awayLineup)

  const style = styleDelta(homeStyle, home, away)
  home.attack += style.attack
  home.defense += style.defense

  const press = pressDelta(homePress)
  away.attack += press.awayAttack
  home.defense += press.homeDefense

  const events: MatchEvent[] = []
  let homeGoals = 0
  let awayGoals = 0

  const homePossessionSkill = avgStat(
    homeLineup,
    (p) => p.stats.passing * 0.65 + p.stats.pace * 0.2 + p.stats.stamina * 0.15,
  )
  const awayPossessionSkill = avgStat(
    awayLineup,
    (p) => p.stats.passing * 0.65 + p.stats.pace * 0.2 + p.stats.stamina * 0.15,
  )
  const homeKeeper = pickGoalkeeper(homeLineup)
  const awayKeeper = pickGoalkeeper(awayLineup)

  const rawStats = {
    possession: { home: 0, away: 0 },
    shots: { home: 0, away: 0 },
    shotsOnTarget: { home: 0, away: 0 },
    passes: { home: 0, away: 0 },
  }

  let possessionTeam: 'home' | 'away' = Math.random() < 0.5 ? 'home' : 'away'
  let buildup = 0

  for (let minute = startMinute; minute <= endMinute; minute++) {
    rawStats.possession[possessionTeam]++

    const isHome = possessionTeam === 'home'
    const offenseLineup = isHome ? homeLineup : awayLineup
    const defenseLineup = isHome ? awayLineup : homeLineup
    const offenseRating = isHome ? home : away
    const defenseRating = isHome ? away : home
    const possSkill = isHome ? homePossessionSkill : awayPossessionSkill
    const oppPossSkill = isHome ? awayPossessionSkill : homePossessionSkill
    const keeper = isHome ? awayKeeper : homeKeeper

    rawStats.passes[possessionTeam] += Math.round(3 + possSkill / 14 + Math.random() * 2)
    buildup++

    const shotChance = clamp(
      0.08 + buildup * 0.028 + (offenseRating.attack - defenseRating.defense) * 0.0045,
      0.04,
      0.34,
    )

    if (Math.random() < shotChance) {
      const shooter = pickAttacker(offenseLineup)
      const defender = pickFacingDefender(defenseLineup)
      rawStats.shots[possessionTeam]++

      const onTargetProb = clamp(0.45 + (shooter.stats.shooting - defender.stats.defense) * 0.0075, 0.18, 0.78)
      if (Math.random() < onTargetProb) {
        rawStats.shotsOnTarget[possessionTeam]++
        const saveProb = clamp(0.44 + (keeper.stats.defense - shooter.stats.shooting) * 0.0075, 0.15, 0.85)
        if (Math.random() >= saveProb) {
          const assist = pickAssist(offenseLineup, shooter.id)
          if (isHome) homeGoals++
          else awayGoals++
          events.push({
            minute,
            type: 'goal',
            team: possessionTeam,
            text: isHome
              ? assist
                ? `⚽ ${shooter.name} 골! (${assist.name} 도움) (${homeGoals}-${awayGoals})`
                : `⚽ ${shooter.name} 골! (${homeGoals}-${awayGoals})`
              : assist
                ? `상대팀 ${shooter.name} 득점 (${assist.name} 도움) (${homeGoals}-${awayGoals})`
                : `상대팀 ${shooter.name} 득점 (${homeGoals}-${awayGoals})`,
            scorerId: shooter.id,
            scorerName: shooter.name,
            assistId: assist?.id,
            assistName: assist?.name,
            homeGoalsAfter: homeGoals,
            awayGoalsAfter: awayGoals,
          })
        } else {
          const text = `${keeper.name} 선방!`
          events.push({
            minute,
            type: 'chance',
            team: possessionTeam,
            text: isHome ? text : `상대팀: ${text}`,
            playerId: shooter.id,
            playerName: shooter.name,
            keeperId: keeper.id,
            keeperName: keeper.name,
          })
        }
      } else {
        const text = CHANCE_TEXTS[Math.floor(Math.random() * CHANCE_TEXTS.length)]
        events.push({
          minute,
          type: 'chance',
          team: possessionTeam,
          text: isHome ? text : `상대팀: ${text}`,
          playerId: shooter.id,
          playerName: shooter.name,
        })
      }

      buildup = 0
      if (Math.random() < 0.7) possessionTeam = isHome ? 'away' : 'home'
    } else {
      const retainProb = clamp(0.55 + (possSkill - oppPossSkill) * 0.0035, 0.3, 0.85)
      if (Math.random() >= retainProb) {
        possessionTeam = isHome ? 'away' : 'home'
        buildup = 0
      }
    }

    const cardTeam: 'home' | 'away' = possessionTeam === 'home' ? 'away' : 'home'
    const cardProb = cardTeam === 'home' ? 0.0035 * press.yellowMultiplier : 0.0035
    if (Math.random() < cardProb) {
      const player = pickCardedPlayer(cardTeam === 'home' ? homeLineup : awayLineup)
      events.push({
        minute,
        type: 'yellow',
        team: cardTeam,
        text: cardTeam === 'home' ? `🟨 ${player.name} 경고` : `🟨 상대팀 ${player.name} 경고`,
        playerId: player.id,
        playerName: player.name,
      })
    }
  }

  const possessionTotal = rawStats.possession.home + rawStats.possession.away
  const homePossessionPct = possessionTotal === 0 ? 50 : Math.round((rawStats.possession.home / possessionTotal) * 100)

  return {
    events,
    homeGoals,
    awayGoals,
    stats: {
      possession: { home: homePossessionPct, away: 100 - homePossessionPct },
      shots: rawStats.shots,
      shotsOnTarget: rawStats.shotsOnTarget,
      passes: rawStats.passes,
    },
  }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
