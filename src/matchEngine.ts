import type { Player } from './types'

export interface MatchEvent {
  minute: number
  type: 'goal' | 'chance' | 'yellow' | 'sub'
  team: 'home' | 'away'
  text: string
}

export interface MatchResult {
  events: MatchEvent[]
  homeGoals: number
  awayGoals: number
}

const ATTACK_POSITIONS = new Set(['ST', 'LW', 'RW', 'CAM', 'CM'])
const DEFENSE_POSITIONS = new Set(['GK', 'CB', 'LB', 'RB', 'CDM'])

export function computeRating(lineup: Player[]) {
  const attackers = lineup.filter((p) => ATTACK_POSITIONS.has(p.position))
  const defenders = lineup.filter((p) => DEFENSE_POSITIONS.has(p.position))

  const avg = (players: Player[], fn: (p: Player) => number) =>
    players.length === 0 ? 50 : players.reduce((sum, p) => sum + fn(p), 0) / players.length

  const attack = avg(attackers, (p) => p.stats.shooting * 0.6 + p.stats.pace * 0.4) * (lineup.reduce((s, p) => s + p.condition, 0) / lineup.length / 100)
  const defense = avg(defenders, (p) => p.stats.defense * 0.7 + p.stats.stamina * 0.3)

  return { attack, defense }
}

function pickAttacker(lineup: Player[]): Player {
  const attackers = lineup.filter((p) => ATTACK_POSITIONS.has(p.position))
  const pool = attackers.length > 0 ? attackers : lineup
  return pool[Math.floor(Math.random() * pool.length)]
}

const CHANCE_TEXTS = ['좋은 기회를 만들었지만 빗나갔습니다', '슈팅이 골키퍼 선방에 막혔습니다', '크로스가 걷혔습니다']

export function simulateMatch(
  homeLineup: Player[],
  awayLineup: Player[],
  homeModifier = 0,
  startMinute = 1,
  endMinute = 90,
): MatchResult {
  const home = computeRating(homeLineup)
  home.attack += homeModifier
  home.defense += homeModifier
  const away = computeRating(awayLineup)

  const events: MatchEvent[] = []
  let homeGoals = 0
  let awayGoals = 0

  const homeGoalProb = clamp(0.008 + (home.attack - away.defense) * 0.00045, 0.002, 0.035)
  const awayGoalProb = clamp(0.008 + (away.attack - home.defense) * 0.00045, 0.002, 0.035)

  for (let minute = startMinute; minute <= endMinute; minute++) {
    if (Math.random() < homeGoalProb) {
      const scorer = pickAttacker(homeLineup)
      homeGoals++
      events.push({ minute, type: 'goal', team: 'home', text: `⚽ ${scorer.name} 골! (${homeGoals}-${awayGoals})` })
    } else if (Math.random() < awayGoalProb) {
      awayGoals++
      events.push({ minute, type: 'goal', team: 'away', text: `상대팀 득점 (${homeGoals}-${awayGoals})` })
    } else if (Math.random() < 0.035) {
      const side = Math.random() < 0.5 ? 'home' : 'away'
      const text = CHANCE_TEXTS[Math.floor(Math.random() * CHANCE_TEXTS.length)]
      events.push({ minute, type: 'chance', team: side, text: side === 'home' ? text : `상대팀: ${text}` })
    } else if (Math.random() < 0.008) {
      const side = Math.random() < 0.5 ? 'home' : 'away'
      events.push({ minute, type: 'yellow', team: side, text: `${side === 'home' ? '우리 팀' : '상대팀'} 옐로카드` })
    }
  }

  return { events, homeGoals, awayGoals }
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
