import type { Team } from './types'
import { simulateMatch, type MatchEvent } from './matchEngine'

export interface PenaltyScore {
  homeGoals: number
  awayGoals: number
}

export interface FixtureResult {
  homeId: string
  awayId: string
  homeGoals: number
  awayGoals: number
  penalties?: PenaltyScore
}

export interface GroupInfo {
  name: string
  teamIds: string[]
  schedule: [string, string][][]
  results: FixtureResult[]
}

export interface StandingRow {
  teamId: string
  played: number
  win: number
  draw: number
  loss: number
  gf: number
  ga: number
  gd: number
  points: number
}

export interface KnockoutMatch {
  id: string
  homeId: string
  awayId: string
  result: FixtureResult | null
}

export interface PlayerStat {
  playerId: string
  name: string
  teamId: string
  goals: number
  assists: number
}

export interface TournamentState {
  groups: GroupInfo[]
  userTeamId: string
  userGroupName: string
  ro8: KnockoutMatch[]
  sf: KnockoutMatch[]
  final: KnockoutMatch[]
  champion: string | null
  playerStats: Record<string, PlayerStat>
}

export type TournamentStage =
  | { kind: 'group'; opponentId: string }
  | { kind: 'knockout'; round: 'ro8' | 'sf' | 'final'; opponentId: string }
  | { kind: 'eliminated'; round: 'group' | 'ro8' | 'sf' | 'final' }
  | { kind: 'champion' }

const GROUP_NAMES = ['A', 'B', 'C', 'D']

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// 3 matchdays for a 4-team group, 2 games each, every team plays once per matchday
// (the standard "circle method" round-robin schedule)
function scheduleMatchdays(ids: string[]): [string, string][][] {
  const [t0, t1, t2, t3] = ids
  return [
    [
      [t0, t1],
      [t2, t3],
    ],
    [
      [t0, t2],
      [t1, t3],
    ],
    [
      [t0, t3],
      [t1, t2],
    ],
  ]
}

export function simulatePenalties(): { homeGoals: number; awayGoals: number; homeWins: boolean } {
  let home = 0
  let away = 0
  const scoreProb = 0.72
  for (let round = 0; round < 5; round++) {
    if (Math.random() < scoreProb) home++
    if (Math.random() < scoreProb) away++
  }
  let safety = 0
  while (home === away && safety < 40) {
    if (Math.random() < scoreProb) home++
    if (Math.random() < scoreProb) away++
    safety++
  }
  if (home === away) {
    if (Math.random() < 0.5) home++
    else away++
  }
  return { homeGoals: home, awayGoals: away, homeWins: home > away }
}

function resolveFixture(home: Team, away: Team, decisive: boolean): { result: FixtureResult; events: MatchEvent[] } {
  const sim = simulateMatch(home.players.slice(0, 11), away.players.slice(0, 11))
  let penalties: FixtureResult['penalties']
  if (decisive && sim.homeGoals === sim.awayGoals) {
    const pso = simulatePenalties()
    penalties = { homeGoals: pso.homeGoals, awayGoals: pso.awayGoals }
  }
  return {
    result: { homeId: home.id, awayId: away.id, homeGoals: sim.homeGoals, awayGoals: sim.awayGoals, penalties },
    events: sim.events,
  }
}

export function applyGoalStats(
  stats: Record<string, PlayerStat>,
  events: MatchEvent[],
  homeTeamId: string,
  awayTeamId: string,
): Record<string, PlayerStat> {
  let next = stats
  for (const e of events) {
    if (e.type !== 'goal') continue
    const teamId = e.team === 'home' ? homeTeamId : awayTeamId
    if (e.scorerId && e.scorerName) {
      const cur = next[e.scorerId] ?? { playerId: e.scorerId, name: e.scorerName, teamId, goals: 0, assists: 0 }
      next = { ...next, [e.scorerId]: { ...cur, goals: cur.goals + 1 } }
    }
    if (e.assistId && e.assistName) {
      const cur = next[e.assistId] ?? { playerId: e.assistId, name: e.assistName, teamId, goals: 0, assists: 0 }
      next = { ...next, [e.assistId]: { ...cur, assists: cur.assists + 1 } }
    }
  }
  return next
}

export function getTopScorers(state: TournamentState, limit = 5): PlayerStat[] {
  return Object.values(state.playerStats)
    .filter((s) => s.goals > 0)
    .sort((a, b) => b.goals - a.goals || b.assists - a.assists)
    .slice(0, limit)
}

export function getTopAssists(state: TournamentState, limit = 5): PlayerStat[] {
  return Object.values(state.playerStats)
    .filter((s) => s.assists > 0)
    .sort((a, b) => b.assists - a.assists || b.goals - a.goals)
    .slice(0, limit)
}

export function fixtureWinner(r: FixtureResult): string {
  if (r.homeGoals !== r.awayGoals) return r.homeGoals > r.awayGoals ? r.homeId : r.awayId
  if (r.penalties) return r.penalties.homeGoals > r.penalties.awayGoals ? r.homeId : r.awayId
  throw new Error('drawn fixture has no decided winner')
}

export function computeStandings(group: GroupInfo): StandingRow[] {
  const rows = new Map<string, StandingRow>()
  for (const id of group.teamIds) {
    rows.set(id, { teamId: id, played: 0, win: 0, draw: 0, loss: 0, gf: 0, ga: 0, gd: 0, points: 0 })
  }
  for (const r of group.results) {
    const h = rows.get(r.homeId)!
    const a = rows.get(r.awayId)!
    h.played++
    a.played++
    h.gf += r.homeGoals
    h.ga += r.awayGoals
    a.gf += r.awayGoals
    a.ga += r.homeGoals
    if (r.homeGoals > r.awayGoals) {
      h.win++
      h.points += 3
      a.loss++
    } else if (r.homeGoals < r.awayGoals) {
      a.win++
      a.points += 3
      h.loss++
    } else {
      h.draw++
      a.draw++
      h.points++
      a.points++
    }
  }
  const list = Array.from(rows.values())
  for (const row of list) row.gd = row.gf - row.ga
  list.sort((x, y) => y.points - x.points || y.gd - x.gd || y.gf - x.gf)
  return list
}

function makeKoMatch(id: string, homeId: string, awayId: string): KnockoutMatch {
  return { id, homeId, awayId, result: null }
}

function roundComplete(round: KnockoutMatch[]): boolean {
  return round.length > 0 && round.every((m) => m.result !== null)
}

function resolveForeignRound(
  round: KnockoutMatch[],
  userTeamId: string,
  teamsById: Map<string, Team>,
  playerStats: Record<string, PlayerStat>,
): { round: KnockoutMatch[]; playerStats: Record<string, PlayerStat> } {
  let stats = playerStats
  const next = round.map((m) => {
    if (m.result) return m
    if (m.homeId === userTeamId || m.awayId === userTeamId) return m
    const home = teamsById.get(m.homeId)!
    const away = teamsById.get(m.awayId)!
    const { result, events } = resolveFixture(home, away, true)
    stats = applyGoalStats(stats, events, m.homeId, m.awayId)
    return { ...m, result }
  })
  return { round: next, playerStats: stats }
}

export function settle(state: TournamentState, allTeams: Team[]): TournamentState {
  const teamsById = new Map(allTeams.map((t) => [t.id, t]))
  let next = state

  const allGroupsComplete = next.groups.every((g) => g.results.length === 6)
  if (allGroupsComplete && next.ro8.length === 0) {
    const standingsByGroup = Object.fromEntries(next.groups.map((g) => [g.name, computeStandings(g)]))
    const qualifier = (name: string, rank: number) => standingsByGroup[name][rank].teamId
    const pairs: [string, string][] = [
      [qualifier('A', 0), qualifier('B', 1)],
      [qualifier('C', 0), qualifier('D', 1)],
      [qualifier('B', 0), qualifier('A', 1)],
      [qualifier('D', 0), qualifier('C', 1)],
    ]
    next = { ...next, ro8: pairs.map(([h, a], i) => makeKoMatch(`ro8-${i}`, h, a)) }
  }

  {
    const { round, playerStats } = resolveForeignRound(next.ro8, next.userTeamId, teamsById, next.playerStats)
    next = { ...next, ro8: round, playerStats }
  }
  if (roundComplete(next.ro8) && next.sf.length === 0) {
    const w = next.ro8.map((m) => fixtureWinner(m.result!))
    next = { ...next, sf: [makeKoMatch('sf-0', w[0], w[1]), makeKoMatch('sf-1', w[2], w[3])] }
  }

  {
    const { round, playerStats } = resolveForeignRound(next.sf, next.userTeamId, teamsById, next.playerStats)
    next = { ...next, sf: round, playerStats }
  }
  if (roundComplete(next.sf) && next.final.length === 0) {
    const w = next.sf.map((m) => fixtureWinner(m.result!))
    next = { ...next, final: [makeKoMatch('final-0', w[0], w[1])] }
  }

  {
    const { round, playerStats } = resolveForeignRound(next.final, next.userTeamId, teamsById, next.playerStats)
    next = { ...next, final: round, playerStats }
  }
  if (next.final[0]?.result && !next.champion) {
    next = { ...next, champion: fixtureWinner(next.final[0].result) }
  }

  return next
}

export function createTournament(userTeamId: string, allTeams: Team[]): TournamentState {
  const others = shuffle(allTeams.filter((t) => t.id !== userTeamId).map((t) => t.id))
  const userGroupIdx = Math.floor(Math.random() * 4)

  const groupTeamIds: string[][] = [[], [], [], []]
  groupTeamIds[userGroupIdx].push(userTeamId)
  let oi = 0
  for (let g = 0; g < 4; g++) {
    while (groupTeamIds[g].length < 4) {
      groupTeamIds[g].push(others[oi])
      oi++
    }
  }

  // No fixtures are resolved yet — every group (including the ones without the
  // user) waits matchday-by-matchday so every team's "played" count stays in
  // sync with a real World Cup schedule, instead of foreign groups instantly
  // finishing all their games.
  const groups: GroupInfo[] = GROUP_NAMES.map((name, idx) => ({
    name,
    teamIds: groupTeamIds[idx],
    schedule: scheduleMatchdays(groupTeamIds[idx]),
    results: [],
  }))

  return settle(
    {
      groups,
      userTeamId,
      userGroupName: GROUP_NAMES[userGroupIdx],
      ro8: [],
      sf: [],
      final: [],
      champion: null,
      playerStats: {},
    },
    allTeams,
  )
}

// Resolves every fixture in matchday `matchdayIdx` that doesn't involve the
// user, across all 4 groups at once — keeping every team's played-count in
// step, the way a real tournament's simultaneous kickoffs would.
function resolveMatchdayAcrossGroups(
  groups: GroupInfo[],
  matchdayIdx: number,
  userTeamId: string,
  teamsById: Map<string, Team>,
  playerStats: Record<string, PlayerStat>,
): { groups: GroupInfo[]; playerStats: Record<string, PlayerStat> } {
  let stats = playerStats
  const nextGroups = groups.map((g) => {
    const pairs = g.schedule[matchdayIdx]
    if (!pairs) return g
    let results = g.results
    for (const [a, b] of pairs) {
      if (a === userTeamId || b === userTeamId) continue
      const already = results.some((r) => (r.homeId === a && r.awayId === b) || (r.homeId === b && r.awayId === a))
      if (already) continue
      const { result, events } = resolveFixture(teamsById.get(a)!, teamsById.get(b)!, false)
      results = [...results, result]
      stats = applyGoalStats(stats, events, a, b)
    }
    return { ...g, results }
  })
  return { groups: nextGroups, playerStats: stats }
}

export function getPendingGroupOpponent(state: TournamentState): string | null {
  const group = state.groups.find((g) => g.name === state.userGroupName)!
  const playedCount = group.results.filter(
    (r) => r.homeId === state.userTeamId || r.awayId === state.userTeamId,
  ).length
  if (playedCount >= 3) return null
  const pair = group.schedule[playedCount].find((p) => p.includes(state.userTeamId))!
  return pair[0] === state.userTeamId ? pair[1] : pair[0]
}

export function getUserGroupStanding(state: TournamentState): { rank: number; standings: StandingRow[] } {
  const group = state.groups.find((g) => g.name === state.userGroupName)!
  const standings = computeStandings(group)
  const rank = standings.findIndex((s) => s.teamId === state.userTeamId)
  return { rank, standings }
}

export function recordUserGroupResult(
  state: TournamentState,
  allTeams: Team[],
  opponentId: string,
  homeGoals: number,
  awayGoals: number,
  events: MatchEvent[],
): TournamentState {
  const userGroup = state.groups.find((g) => g.name === state.userGroupName)!
  const matchdayIdx = userGroup.results.filter(
    (r) => r.homeId === state.userTeamId || r.awayId === state.userTeamId,
  ).length

  let groups = state.groups.map((g) => {
    if (g.name !== state.userGroupName) return g
    return { ...g, results: [...g.results, { homeId: state.userTeamId, awayId: opponentId, homeGoals, awayGoals }] }
  })
  let playerStats = applyGoalStats(state.playerStats, events, state.userTeamId, opponentId)

  const teamsById = new Map(allTeams.map((t) => [t.id, t]))
  const resolved = resolveMatchdayAcrossGroups(groups, matchdayIdx, state.userTeamId, teamsById, playerStats)
  groups = resolved.groups
  playerStats = resolved.playerStats

  return settle({ ...state, groups, playerStats }, allTeams)
}

export function recordUserKnockoutResult(
  state: TournamentState,
  allTeams: Team[],
  round: 'ro8' | 'sf' | 'final',
  result: FixtureResult,
  events: MatchEvent[],
): TournamentState {
  const key = round
  const list = state[key].map((m) =>
    m.homeId === state.userTeamId || m.awayId === state.userTeamId ? { ...m, result } : m,
  )
  const playerStats = applyGoalStats(state.playerStats, events, result.homeId, result.awayId)
  return settle({ ...state, [key]: list, playerStats }, allTeams)
}

export function getTournamentStage(state: TournamentState): TournamentStage {
  const group = state.groups.find((g) => g.name === state.userGroupName)!
  const userPlayedGroup = group.results.filter(
    (r) => r.homeId === state.userTeamId || r.awayId === state.userTeamId,
  ).length
  if (userPlayedGroup < 3) {
    return { kind: 'group', opponentId: getPendingGroupOpponent(state)! }
  }

  const { rank } = getUserGroupStanding(state)
  if (rank >= 2) return { kind: 'eliminated', round: 'group' }

  const rounds: ['ro8' | 'sf' | 'final', KnockoutMatch[]][] = [
    ['ro8', state.ro8],
    ['sf', state.sf],
    ['final', state.final],
  ]
  for (const [round, matches] of rounds) {
    const m = matches.find((x) => x.homeId === state.userTeamId || x.awayId === state.userTeamId)
    if (!m) return { kind: 'eliminated', round }
    if (!m.result) {
      const opponentId = m.homeId === state.userTeamId ? m.awayId : m.homeId
      return { kind: 'knockout', round, opponentId }
    }
    if (fixtureWinner(m.result) !== state.userTeamId) return { kind: 'eliminated', round }
  }

  return { kind: 'champion' }
}
