import { useEffect, useRef, useState } from 'react'
import type { Player, MatchOutcome } from './types'
import {
  computePlayerRatings,
  conditionTier,
  liveConditionFor,
  ratingTier,
  simulateMatch,
  type MatchEvent,
  type MatchStats,
  type PressLevel,
  type TacticStyle,
} from './matchEngine'
import type { PenaltyScore } from './tournament'
import MatchPitchAnimation from './MatchPitchAnimation'
import './MatchSimulator.css'

type PkZone = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br'
const PK_ZONES: PkZone[] = ['tl', 'tc', 'tr', 'bl', 'bc', 'br']

interface PkKick {
  scored: boolean
  zone?: PkZone
  keeperZone?: PkZone
}

function resolveUserKick(zone: PkZone): { scored: boolean; keeperZone: PkZone } {
  const missChance: Record<PkZone, number> = { tl: 0.1, tr: 0.1, tc: 0.05, bc: 0.06, bl: 0.04, br: 0.04 }
  const keeperZone = PK_ZONES[Math.floor(Math.random() * PK_ZONES.length)]
  if (Math.random() < missChance[zone]) return { scored: false, keeperZone }
  if (keeperZone === zone) {
    const saveChance: Record<PkZone, number> = { tl: 0.5, tr: 0.5, tc: 0.68, bc: 0.72, bl: 0.78, br: 0.78 }
    return { scored: Math.random() >= saveChance[zone], keeperZone }
  }
  return { scored: true, keeperZone }
}

function resolveAwayKick(): boolean {
  return Math.random() < 0.76
}

function shootoutStatus(home: PkKick[], away: PkKick[]): { done: boolean; homeWins: boolean } {
  const homeGoals = home.filter((k) => k.scored).length
  const awayGoals = away.filter((k) => k.scored).length
  const homeTaken = home.length
  const awayTaken = away.length
  if (homeTaken < 5 || awayTaken < 5) {
    const remainingHome = 5 - homeTaken
    const remainingAway = 5 - awayTaken
    if (homeGoals - awayGoals > remainingAway) return { done: true, homeWins: true }
    if (awayGoals - homeGoals > remainingHome) return { done: true, homeWins: false }
    return { done: false, homeWins: false }
  }
  if (homeTaken === awayTaken && homeGoals !== awayGoals) return { done: true, homeWins: homeGoals > awayGoals }
  return { done: false, homeWins: false }
}

function PenaltyShootout({
  awayTeamName,
  onComplete,
}: {
  awayTeamName: string
  onComplete: (pk: { homeGoals: number; awayGoals: number; homeWins: boolean }) => void
}) {
  const [home, setHome] = useState<PkKick[]>([])
  const [away, setAway] = useState<PkKick[]>([])
  const [revealZone, setRevealZone] = useState<PkZone | null>(null)
  const [lastMessage, setLastMessage] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const completedRef = useRef(false)

  const status = shootoutStatus(home, away)
  const turn: 'home' | 'away' = home.length <= away.length ? 'home' : 'away'

  useEffect(() => {
    if (status.done && !completedRef.current) {
      completedRef.current = true
      const homeGoals = home.filter((k) => k.scored).length
      const awayGoals = away.filter((k) => k.scored).length
      window.setTimeout(() => onComplete({ homeGoals, awayGoals, homeWins: status.homeWins }), 900)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.done])

  useEffect(() => {
    if (status.done || busy || turn !== 'away') return
    setBusy(true)
    const t = window.setTimeout(() => {
      const scored = resolveAwayKick()
      setLastMessage(scored ? `⚽ ${awayTeamName} 득점` : `🧤 ${awayTeamName} 실축`)
      window.setTimeout(() => {
        setAway((prev) => [...prev, { scored }])
        setLastMessage(null)
        setBusy(false)
      }, 700)
    }, 700)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, home.length, away.length, status.done])

  function takeKick(zone: PkZone) {
    if (busy || status.done || turn !== 'home') return
    setBusy(true)
    const { scored, keeperZone } = resolveUserKick(zone)
    setRevealZone(keeperZone)
    setLastMessage(scored ? '⚽ 골!!' : keeperZone === zone ? '🧤 선방당했습니다' : '❌ 골대를 벗어났습니다')
    window.setTimeout(() => {
      setHome((prev) => [...prev, { scored, zone, keeperZone }])
      setRevealZone(null)
      setLastMessage(null)
      setBusy(false)
    }, 900)
  }

  const homeGoals = home.filter((k) => k.scored).length
  const awayGoals = away.filter((k) => k.scored).length
  const dotCount = Math.max(5, home.length, away.length)

  return (
    <div className="pk-shootout">
      <p className="pk-title">🥅 승부차기</p>
      <div className="pk-score-row">
        <div className="pk-dots">
          {Array.from({ length: dotCount }).map((_, i) => {
            const k = home[i]
            return (
              <span key={i} className={`pk-dot ${!k ? 'pending' : k.scored ? 'scored' : 'missed'}`}>
                {k ? (k.scored ? '⚽' : '❌') : ''}
              </span>
            )
          })}
        </div>
        <div className="pk-score-mid">
          {homeGoals} : {awayGoals}
        </div>
        <div className="pk-dots">
          {Array.from({ length: dotCount }).map((_, i) => {
            const k = away[i]
            return (
              <span key={i} className={`pk-dot ${!k ? 'pending' : k.scored ? 'scored' : 'missed'}`}>
                {k ? (k.scored ? '⚽' : '❌') : ''}
              </span>
            )
          })}
        </div>
      </div>

      {status.done ? (
        <p className="pk-status">{status.homeWins ? '승부차기 승리! 🎉' : '승부차기 패배...'}</p>
      ) : (
        <>
          <p className="pk-status">
            {lastMessage ?? (turn === 'home' ? '내 차례 — 노릴 코너를 선택하세요' : `${awayTeamName}의 키커가 슛을 준비합니다...`)}
          </p>
          <div className="pk-goal">
            {PK_ZONES.map((z) => (
              <button
                key={z}
                type="button"
                className={`pk-zone ${revealZone === z ? 'keeper' : ''}`}
                disabled={busy || turn !== 'home'}
                onClick={() => takeKick(z)}
              >
                {revealZone === z ? '🧤' : ''}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

interface MatchSimulatorProps {
  homeLineup: Player[]
  bench: Player[]
  homeFormation: string
  homeFlag?: string
  awayTeamName: string
  awayFlag?: string
  awayLineup: Player[]
  awayFormation: string
  formationModifier?: number
  varianceRange?: number
  shapeDelta?: number
  tacticStyle?: TacticStyle
  widthDelta?: number
  press?: PressLevel
  decisive?: boolean
  /** Show the group-draw ceremony modal — only true for the tournament's very first match;
   * the draw happens once before the group stage, not before every fixture. */
  showDraw?: boolean
  /** The user's group name (e.g. "B조"), shown as the modal's eyebrow label. */
  drawGroupName?: string
  /** All 4 teams in the user's group, user's own team first — the modal reveals the other
   * three one at a time, like an actual World Cup group draw. */
  drawGroupTeams?: { name: string; flag?: string; matchday?: number }[]
  /** Fires once, the moment the draw ceremony finishes (or immediately if showDraw is false). */
  onDrawComplete?: () => void
  /** Our starting XI's attack/defense rating, shown side by side with the opponent's for comparison. */
  homeRating?: { attack: number; defense: number }
  /** Opponent's attack/defense rating — omit to hide. */
  opponentRating?: { attack: number; defense: number }
  /** Jump back to the tactics board from the pre-kickoff card. */
  onGoToTactics?: () => void
  onMatchEnd: (
    outcome: MatchOutcome,
    homeGoals: number,
    awayGoals: number,
    log: MatchEvent[],
    finalHomeLineup: Player[],
    stats: MatchStats,
    penalties?: PenaltyScore,
  ) => void
}

const EMPTY_STATS: MatchStats = {
  possession: { home: 50, away: 50 },
  shots: { home: 0, away: 0 },
  shotsOnTarget: { home: 0, away: 0 },
  passes: { home: 0, away: 0 },
}

const TICK_MS = 330
const GOAL_PAUSE_MS = 2200
const MAX_SUBS = 3

const TACTIC_STYLE_LABELS: Record<TacticStyle, string> = {
  possession: '점유율 축구',
  balanced: '밸런스',
  counter: '역습 축구',
}

const PRESS_LEVEL_LABELS: Record<PressLevel, string> = {
  low: '낮음',
  medium: '보통',
  high: '높음',
}

type PosCategory = 'GK' | 'DF' | 'MF' | 'FW'
const POSITION_CATEGORY: Record<string, PosCategory> = {
  GK: 'GK',
  CB: 'DF',
  LB: 'DF',
  RB: 'DF',
  LWB: 'DF',
  RWB: 'DF',
  CDM: 'MF',
  CM: 'MF',
  CAM: 'MF',
  LM: 'MF',
  RM: 'MF',
  LW: 'FW',
  RW: 'FW',
  ST: 'FW',
}
const POSITION_CATEGORY_ORDER: PosCategory[] = ['GK', 'DF', 'MF', 'FW']
const POSITION_CATEGORY_LABELS: Record<PosCategory, string> = {
  GK: '🧤 골키퍼',
  DF: '🛡️ 수비',
  MF: '⚙️ 미드필더',
  FW: '⚔️ 공격',
}

function groupByPositionCategory(players: Player[]): { category: PosCategory; players: Player[] }[] {
  return POSITION_CATEGORY_ORDER.map((category) => ({
    category,
    players: players.filter((p) => (POSITION_CATEGORY[p.position] ?? 'MF') === category),
  })).filter((group) => group.players.length > 0)
}

function RatingCompareRows({
  homeRating,
  opponentRating,
}: {
  homeRating: { attack: number; defense: number }
  opponentRating: { attack: number; defense: number }
}) {
  return (
    <>
      {(
        [
          { key: 'attack', icon: '⚔️', home: homeRating.attack, away: opponentRating.attack },
          { key: 'defense', icon: '🛡️', home: homeRating.defense, away: opponentRating.defense },
        ] as const
      ).map((row) => {
        const home = Math.round(row.home)
        const away = Math.round(row.away)
        return (
          <div key={row.key} className="compare-row">
            <span className={`compare-value ${home >= away ? 'lead' : ''}`}>{home}</span>
            <div className="compare-track">
              <div className="compare-track-half home">
                <div className="compare-fill home" style={{ width: `${Math.min(100, home)}%` }} />
              </div>
              <span className="compare-icon">{row.icon}</span>
              <div className="compare-track-half away">
                <div className="compare-fill away" style={{ width: `${Math.min(100, away)}%` }} />
              </div>
            </div>
            <span className={`compare-value ${away > home ? 'lead' : ''}`}>{away}</span>
          </div>
        )
      })}
    </>
  )
}

// Momentum: which side has created more of the action in the last few in-game
// minutes — goals count for more than a mere chance. Purely a presentation read
// on already-generated events, not part of the simulation itself.
const MOMENTUM_WINDOW_MIN = 12
const MOMENTUM_GOAL_WEIGHT = 3
const MOMENTUM_CHANCE_WEIGHT = 1

function computeMomentum(log: MatchEvent[], minute: number): number {
  let home = 0
  let away = 0
  for (const e of log) {
    if (e.type !== 'goal' && e.type !== 'chance') continue
    if (minute - e.minute > MOMENTUM_WINDOW_MIN) continue
    const weight = e.type === 'goal' ? MOMENTUM_GOAL_WEIGHT : MOMENTUM_CHANCE_WEIGHT
    if (e.team === 'home') home += weight
    else away += weight
  }
  const total = home + away
  if (total === 0) return 50
  return Math.round((home / total) * 100)
}

function MatchClockBar({
  minute,
  homeGoalScorers,
  awayGoalScorers,
}: {
  minute: number
  homeGoalScorers: MatchEvent[]
  awayGoalScorers: MatchEvent[]
}) {
  return (
    <div className="match-clock">
      <span className="match-clock-goals home">
        {homeGoalScorers.map((e, i) => (
          <span key={i} className="match-clock-goal">
            ⚽ {e.scorerName} {e.minute}'
          </span>
        ))}
      </span>
      <span className="match-clock-minute">{minute}'</span>
      <span className="match-clock-goals away">
        {awayGoalScorers.map((e, i) => (
          <span key={i} className="match-clock-goal">
            {e.scorerName} {e.minute}' ⚽
          </span>
        ))}
      </span>
    </div>
  )
}

function MomentumBar({
  log,
  minute,
  homeFlag,
  awayFlag,
}: {
  log: MatchEvent[]
  minute: number
  homeFlag?: string
  awayFlag?: string
}) {
  const homePct = computeMomentum(log, minute)
  const readout = homePct >= 62 ? '우리 팀 우세' : homePct <= 38 ? '상대 팀 우세' : '팽팽한 흐름'
  return (
    <div className="momentum-bar">
      <div className="momentum-row">
        <span className="momentum-flag">{homeFlag ?? '🏳️'}</span>
        <div className="momentum-track">
          <div className="momentum-fill home" style={{ width: `${homePct}%` }} />
          <div className="momentum-fill away" style={{ width: `${100 - homePct}%` }} />
        </div>
        <span className="momentum-flag">{awayFlag ?? '🏳️'}</span>
      </div>
      <span className={`momentum-readout ${homePct >= 62 ? 'home' : homePct <= 38 ? 'away' : ''}`}>{readout}</span>
    </div>
  )
}

function MatchRatingsPanel({
  homeRoster,
  awayRoster,
  awayTeamName,
  homeFlag,
  awayFlag,
  log,
  minute,
}: {
  homeRoster: Player[]
  awayRoster: Player[]
  awayTeamName: string
  homeFlag?: string
  awayFlag?: string
  log: MatchEvent[]
  minute: number
}) {
  const ratings = computePlayerRatings(homeRoster, awayRoster, log).sort((a, b) => b.rating - a.rating)
  if (ratings.length === 0) return null
  const playerById = new Map([...homeRoster, ...awayRoster].map((p) => [p.id, p]))
  return (
    <div className="match-ratings">
      <span className="match-ratings-title">⭐ 실시간 평점 · 컨디션</span>
      <div className="match-ratings-list">
        {ratings.map((r, i) => {
          const player = playerById.get(r.id)
          const condition = player ? liveConditionFor(player, minute, log) : null
          return (
            <div
              key={r.id}
              className={`match-ratings-row ${i === 0 ? 'top' : ''} ${i === ratings.length - 1 ? 'bottom' : ''}`}
            >
              <span className="match-ratings-flag">{r.team === 'home' ? homeFlag ?? '🏳️' : awayFlag ?? '🏳️'}</span>
              <span className="match-ratings-name">{r.name}</span>
              <span className="match-ratings-pos">{r.position}</span>
              {condition !== null && (
                <span className={`match-ratings-condition ${conditionTier(condition)}`} title={`체력 ${condition}`}>
                  <span className="match-ratings-condition-icon">🔋</span>
                  <span className="match-ratings-condition-track">
                    <span className="match-ratings-condition-fill" style={{ width: `${condition}%` }} />
                  </span>
                </span>
              )}
              <span className={`match-ratings-value ${ratingTier(r.rating)}`}>{r.rating.toFixed(1)}</span>
            </div>
          )
        })}
      </div>
      <span className="match-ratings-hint">
        {homeFlag ?? '🏳️'} 우리 팀 · {awayFlag ?? '🏳️'} {awayTeamName}
      </span>
    </div>
  )
}

function MatchLogLine({ e }: { e: MatchEvent }) {
  if (e.type !== 'goal') {
    return (
      <div className={`match-log-item ${e.type} ${e.team}`}>
        <span className="log-minute">{e.minute}'</span> {e.text}
      </div>
    )
  }
  const conceded = e.team === 'away'
  return (
    <div className={`match-log-item goal goal-line ${e.team}`}>
      <span className="log-minute">{e.minute}'</span>
      <div className="goal-line-body">
        <span className="goal-scorer">
          <span className="goal-icon">{conceded ? '🥅' : '⚽'}</span>
          {e.scorerName}
          <span className="goal-verb">골!</span>
          <span className="goal-score-badge">
            {e.homeGoalsAfter}-{e.awayGoalsAfter}
          </span>
        </span>
        {e.assistName && (
          <span className="goal-assist">
            <span className="goal-assist-icon">🅰️</span>
            {e.assistName} 도움
          </span>
        )}
      </div>
    </div>
  )
}

export function MatchReport({
  log,
  homeGoals,
  awayGoals,
  awayTeamName,
}: {
  log: MatchEvent[]
  homeGoals: number
  awayGoals: number
  awayTeamName: string
}) {
  const goals = log.filter((e) => e.type === 'goal')
  const cards = log.filter((e) => e.type === 'yellow')
  const subs = log.filter((e) => e.type === 'sub')

  return (
    <div className="match-report">
      <h3>매치 리포트</h3>
      <div className="report-score">
        우리 팀 <strong>{homeGoals}</strong> : <strong>{awayGoals}</strong> {awayTeamName}
      </div>

      <div className="report-section">
        <span className="report-label">⚽ 득점</span>
        <div className="report-items">
          {goals.length === 0 ? (
            <span className="report-empty">득점 없음</span>
          ) : (
            goals.map((e, i) => (
              <span key={i} className={`report-chip goal-chip ${e.team}`}>
                {e.minute}' {e.team === 'away' && '상대팀 '}
                <strong>{e.scorerName}</strong> 골!
                {e.assistName && <span className="report-chip-assist"> · 🅰️ {e.assistName}</span>}
              </span>
            ))
          )}
        </div>
      </div>

      <div className="report-section">
        <span className="report-label">🟨 경고</span>
        <div className="report-items">
          {cards.length === 0 ? (
            <span className="report-empty">없음</span>
          ) : (
            cards.map((e, i) => (
              <span key={i} className={`report-chip ${e.team}`}>
                {e.minute}' {e.text}
              </span>
            ))
          )}
        </div>
      </div>

      <div className="report-section">
        <span className="report-label">🔄 교체</span>
        <div className="report-items">
          {subs.length === 0 ? (
            <span className="report-empty">없음</span>
          ) : (
            subs.map((e, i) => (
              <span key={i} className="report-chip home">
                {e.minute}' {e.text.replace('🔄 교체: ', '')}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  )
}

export default function MatchSimulator({
  homeLineup,
  bench,
  homeFormation,
  homeFlag,
  awayTeamName,
  awayFlag,
  awayLineup,
  awayFormation,
  formationModifier = 0,
  varianceRange = 0,
  shapeDelta = 0,
  tacticStyle = 'balanced',
  widthDelta = 0,
  press = 'medium',
  decisive = false,
  showDraw = false,
  drawGroupName,
  drawGroupTeams,
  onDrawComplete,
  homeRating,
  opponentRating,
  onGoToTactics,
  onMatchEnd,
}: MatchSimulatorProps) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'penalties' | 'finished'>('idle')
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [minute, setMinute] = useState(0)
  const [log, setLog] = useState<MatchEvent[]>([])
  const [lastEvent, setLastEvent] = useState<MatchEvent | null>(null)
  const [homeGoals, setHomeGoals] = useState(0)
  const [awayGoals, setAwayGoals] = useState(0)
  const [penaltyResult, setPenaltyResult] = useState<PenaltyScore | null>(null)
  const [activeLineup, setActiveLineup] = useState<Player[]>(homeLineup)
  const [activeBench, setActiveBench] = useState<Player[]>(bench)
  const [subsUsed, setSubsUsed] = useState(0)
  const [subPanelOpen, setSubPanelOpen] = useState(false)
  const subPanelOpenRef = useRef(false)
  subPanelOpenRef.current = subPanelOpen
  const [outId, setOutId] = useState('')
  const [liveTacticStyle, setLiveTacticStyle] = useState<TacticStyle>(tacticStyle)
  const [livePress, setLivePress] = useState<PressLevel>(press)

  const groupTeams =
    drawGroupTeams && drawGroupTeams.length > 0
      ? drawGroupTeams
      : [
          { name: '우리 팀', flag: homeFlag },
          { name: awayTeamName, flag: awayFlag, matchday: 1 },
        ]
  const groupOpponents = groupTeams.slice(1)

  const [drawRevealed, setDrawRevealed] = useState(0)
  const [drawSpinning, setDrawSpinning] = useState(true)
  const [drawClosing, setDrawClosing] = useState(false)
  const [drawFinished, setDrawFinished] = useState(!showDraw)

  const eventsRef = useRef<MatchEvent[]>([])
  const revealedRef = useRef(0)
  const intervalRef = useRef<number | null>(null)
  const modifierRef = useRef(0)
  const minuteRef = useRef(0)
  const statsRef = useRef<MatchStats | null>(null)
  const tickFnRef = useRef<(() => void) | null>(null)
  const [halftimePaused, setHalftimePaused] = useState(false)

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearTimeout(intervalRef.current)
    }
  }, [])

  // "조추첨" group-draw ceremony: only plays before the tournament's first match
  // (a real draw happens once, before the group stage — not before every fixture),
  // and reveals the other teams in the group one at a time, not just the next opponent
  useEffect(() => {
    if (phase !== 'idle' || !showDraw) return
    const total = groupOpponents.length
    setDrawRevealed(0)
    setDrawSpinning(true)
    setDrawClosing(false)
    setDrawFinished(total === 0)
    if (total === 0) {
      onDrawComplete?.()
      return
    }

    const timeouts: number[] = []
    let t = 850
    for (let i = 0; i < total; i++) {
      const revealAt = t
      timeouts.push(
        window.setTimeout(() => {
          setDrawSpinning(false)
          setDrawRevealed(i + 1)
        }, revealAt),
      )
      t += 600
      if (i < total - 1) {
        timeouts.push(window.setTimeout(() => setDrawSpinning(true), t))
        t += 750
      }
    }
    t += 550
    timeouts.push(window.setTimeout(() => setDrawClosing(true), t))
    t += 400
    timeouts.push(
      window.setTimeout(() => {
        setDrawFinished(true)
        onDrawComplete?.()
      }, t),
    )

    return () => timeouts.forEach((tm) => window.clearTimeout(tm))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, showDraw, groupOpponents.length])

  function start() {
    if (homeLineup.length < 11) return
    const randomVariance = varianceRange > 0 ? (Math.random() * 2 - 1) * varianceRange : 0
    modifierRef.current = formationModifier + randomVariance

    const result = simulateMatch(
      homeLineup,
      awayLineup,
      modifierRef.current,
      1,
      90,
      shapeDelta,
      liveTacticStyle,
      widthDelta,
      livePress,
    )
    eventsRef.current = result.events
    statsRef.current = result.stats
    revealedRef.current = 0
    setLog([])
    setLastEvent(null)
    setHomeGoals(0)
    setAwayGoals(0)
    setPenaltyResult(null)
    setMinute(0)
    minuteRef.current = 0
    setActiveLineup(homeLineup)
    setActiveBench(bench)
    setSubsUsed(0)
    setHalftimePaused(false)
    setPhase('playing')
    setOverlayOpen(true)

    const tick = () => {
      const next = minuteRef.current + 1
      minuteRef.current = next
      setMinute(next)

      const newlyRevealed: MatchEvent[] = []
      while (
        revealedRef.current < eventsRef.current.length &&
        eventsRef.current[revealedRef.current].minute <= next
      ) {
        newlyRevealed.push(eventsRef.current[revealedRef.current])
        revealedRef.current++
      }
      let scoredGoal = false
      if (newlyRevealed.length > 0) {
        setLog((prev) => [...prev, ...newlyRevealed])
        setLastEvent(newlyRevealed[newlyRevealed.length - 1])
        for (const ev of newlyRevealed) {
          if (ev.type === 'goal') {
            scoredGoal = true
            if (ev.team === 'home') setHomeGoals((g) => g + 1)
            else setAwayGoals((g) => g + 1)
          }
        }
      }
      if (next === 45) {
        const halftimeEvent: MatchEvent = { minute: 45, type: 'tactic', team: 'home', text: '🟨 전반 종료' }
        eventsRef.current = eventsRef.current
          .slice(0, revealedRef.current)
          .concat([halftimeEvent], eventsRef.current.slice(revealedRef.current))
        revealedRef.current += 1
        setLog((prev) => [...prev, halftimeEvent])
        setHalftimePaused(true)
        return
      }
      if (next >= 90) {
        setPhase('finished')
      } else if (subPanelOpenRef.current) {
        // paused while the sub panel is open — resumed by the effect below once it closes
        intervalRef.current = null
      } else {
        intervalRef.current = window.setTimeout(tick, scoredGoal ? TICK_MS + GOAL_PAUSE_MS : TICK_MS)
      }
    }
    tickFnRef.current = tick

    intervalRef.current = window.setTimeout(tick, TICK_MS)
  }

  // Pause the clock while picking a substitution, and pick back up once the panel closes.
  useEffect(() => {
    if (subPanelOpen) {
      if (intervalRef.current) {
        window.clearTimeout(intervalRef.current)
        intervalRef.current = null
      }
    } else if (phase === 'playing' && !halftimePaused && !intervalRef.current && tickFnRef.current) {
      intervalRef.current = window.setTimeout(() => tickFnRef.current?.(), TICK_MS)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subPanelOpen])

  function resumeSecondHalf() {
    setHalftimePaused(false)
    const kickoffEvent: MatchEvent = { minute: 45, type: 'tactic', team: 'home', text: '⏱️ 후반 시작' }
    eventsRef.current = eventsRef.current
      .slice(0, revealedRef.current)
      .concat([kickoffEvent], eventsRef.current.slice(revealedRef.current))
    revealedRef.current += 1
    setLog((prev) => [...prev, kickoffEvent])
    setLastEvent(kickoffEvent)
    intervalRef.current = window.setTimeout(() => tickFnRef.current?.(), TICK_MS)
  }

  function performSub(outPlayer: Player, inPlayer: Player) {
    if (subsUsed >= MAX_SUBS) return

    const newLineup = activeLineup.map((p) => (p.id === outPlayer.id ? inPlayer : p))
    const newBench = activeBench.filter((p) => p.id !== inPlayer.id).concat([outPlayer])

    const continuation = simulateMatch(
      newLineup,
      awayLineup,
      modifierRef.current,
      minuteRef.current + 1,
      90,
      shapeDelta,
      liveTacticStyle,
      widthDelta,
      livePress,
    )
    const subEvent: MatchEvent = {
      minute: minuteRef.current,
      type: 'sub',
      team: 'home',
      text: `🔄 교체: ${outPlayer.name} → ${inPlayer.name}`,
      playerId: inPlayer.id,
      playerName: inPlayer.name,
    }

    eventsRef.current = eventsRef.current.slice(0, revealedRef.current).concat([subEvent], continuation.events)
    revealedRef.current += 1
    setLog((prev) => [...prev, subEvent])
    setLastEvent(subEvent)
    setActiveLineup(newLineup)
    setActiveBench(newBench)
    setSubsUsed((s) => s + 1)
    setSubPanelOpen(false)
    setOutId('')
  }

  function changeTactics(nextStyle: TacticStyle, nextPress: PressLevel) {
    if (phase !== 'playing') return
    if (nextStyle === liveTacticStyle && nextPress === livePress) return

    const continuation = simulateMatch(
      activeLineup,
      awayLineup,
      modifierRef.current,
      minuteRef.current + 1,
      90,
      shapeDelta,
      nextStyle,
      widthDelta,
      nextPress,
    )
    const styleLabel = TACTIC_STYLE_LABELS[nextStyle]
    const pressLabel = PRESS_LEVEL_LABELS[nextPress]
    const tacticEvent: MatchEvent = {
      minute: minuteRef.current,
      type: 'tactic',
      team: 'home',
      text: `📋 전술 변경: ${styleLabel} · ${pressLabel} 압박`,
    }

    eventsRef.current = eventsRef.current.slice(0, revealedRef.current).concat([tacticEvent], continuation.events)
    revealedRef.current += 1
    setLog((prev) => [...prev, tacticEvent])
    setLastEvent(tacticEvent)
    setLiveTacticStyle(nextStyle)
    setLivePress(nextPress)
  }

  function statDelta(a: Player, b: Player): number {
    const keys: (keyof Player['stats'])[] = ['pace', 'shooting', 'passing', 'stamina', 'defense']
    return keys.reduce((sum, k) => sum + (b.stats[k] - a.stats[k]), 0)
  }

  useEffect(() => {
    if (phase !== 'finished') return
    if (decisive && homeGoals === awayGoals) {
      if (!penaltyResult) setPhase('penalties')
      return
    }
    const outcome: MatchOutcome = homeGoals > awayGoals ? 'win' : homeGoals < awayGoals ? 'loss' : 'draw'
    onMatchEnd(outcome, homeGoals, awayGoals, log, activeLineup, statsRef.current ?? EMPTY_STATS)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  function handleShootoutComplete(pk: { homeGoals: number; awayGoals: number; homeWins: boolean }) {
    const penalties: PenaltyScore = { homeGoals: pk.homeGoals, awayGoals: pk.awayGoals }
    setPenaltyResult(penalties)
    onMatchEnd(pk.homeWins ? 'win' : 'loss', homeGoals, awayGoals, log, activeLineup, statsRef.current ?? EMPTY_STATS, penalties)
    setPhase('finished')
  }

  const outPlayerPreview = activeLineup.find((p) => p.id === outId) ?? null
  const benchSamePos = outPlayerPreview
    ? activeBench.filter((p) => p.position === outPlayerPreview.position)
    : []
  const benchOtherPos = outPlayerPreview
    ? activeBench.filter((p) => p.position !== outPlayerPreview.position)
    : activeBench

  const subControls = phase === 'playing' && (
    <div className="sub-controls">
      <button
        type="button"
        className="pill"
        disabled={subsUsed >= MAX_SUBS}
        onClick={() => {
          setSubPanelOpen((v) => !v)
          setOutId('')
        }}
      >
        선수 교체 ({MAX_SUBS - subsUsed}회 남음)
      </button>
      {subPanelOpen && (
        <div className="sub-panel">
          {!outPlayerPreview ? (
            <>
              <p className="sub-panel-hint">교체할 선수를 탭하세요</p>
              {groupByPositionCategory(activeLineup).map((group) => (
                <div key={group.category} className="sub-pick-group">
                  <span className="sub-pick-group-label">{POSITION_CATEGORY_LABELS[group.category]}</span>
                  <div className="sub-pick-grid">
                    {group.players.map((p) => (
                      <button key={p.id} type="button" className="sub-pick-btn" onClick={() => setOutId(p.id)}>
                        <span className="sub-pick-pos">{p.position}</span>
                        <span className="sub-pick-name">{p.name}</span>
                        <span className="sub-pick-cond">컨디션 {p.condition}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <>
              <div className="sub-panel-hint sub-panel-hint-row">
                <span>
                  <span className="sub-pick-pos">{outPlayerPreview.position}</span> {outPlayerPreview.name} 아웃 →
                  투입할 선수 탭
                </span>
                <button type="button" className="sub-back-btn" onClick={() => setOutId('')}>
                  ← 다시 선택
                </button>
              </div>
              {activeBench.length === 0 ? (
                <p className="report-empty">교체 가능한 벤치 선수가 없습니다</p>
              ) : (
                groupByPositionCategory([...benchSamePos, ...benchOtherPos]).map((group) => (
                  <div key={group.category} className="sub-pick-group">
                    <span className="sub-pick-group-label">{POSITION_CATEGORY_LABELS[group.category]}</span>
                    <div className="sub-pick-grid">
                      {group.players.map((p) => {
                        const delta = statDelta(outPlayerPreview, p)
                        return (
                          <button
                            key={p.id}
                            type="button"
                            className="sub-pick-btn sub-pick-btn-in"
                            onClick={() => performSub(outPlayerPreview, p)}
                          >
                            <span className="sub-pick-pos">{p.position}</span>
                            <span className="sub-pick-name">{p.name}</span>
                            <span className={`sub-pick-delta ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}`}>
                              {delta > 0 ? '+' : ''}
                              {delta}
                            </span>
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))
              )}
            </>
          )}
        </div>
      )}
    </div>
  )

  const tacticControls = phase === 'playing' && (
    <div className="tactic-live-switch">
      <span className="tactic-live-switch-label">📋 실시간 전술 지시</span>
      <div className="pill-row">
        {(['possession', 'balanced', 'counter'] as const).map((s) => (
          <button
            key={s}
            type="button"
            className={`pill sm ${liveTacticStyle === s ? 'active' : ''}`}
            onClick={() => changeTactics(s, livePress)}
          >
            {TACTIC_STYLE_LABELS[s]}
          </button>
        ))}
      </div>
      <div className="pill-row">
        {(['low', 'medium', 'high'] as const).map((p) => (
          <button
            key={p}
            type="button"
            className={`pill sm ${livePress === p ? 'active' : ''}`}
            onClick={() => changeTactics(liveTacticStyle, p)}
          >
            {PRESS_LEVEL_LABELS[p]}
          </button>
        ))}
      </div>
    </div>
  )

  function finalResultText() {
    if (penaltyResult) {
      const won = penaltyResult.homeGoals > penaltyResult.awayGoals
      return `경기 종료! 정규시간 ${homeGoals}:${awayGoals} 무승부 — 승부차기 ${penaltyResult.homeGoals}:${penaltyResult.awayGoals} ${won ? '승리 🎉' : '패배'}`
    }
    return `경기 종료! ${homeGoals > awayGoals ? '승리했습니다 🎉' : homeGoals < awayGoals ? '패배했습니다' : '무승부입니다'}`
  }

  const drawAllRevealed = drawRevealed >= groupOpponents.length
  const homeGoalScorers = log.filter((e) => e.type === 'goal' && e.team === 'home')
  const awayGoalScorers = log.filter((e) => e.type === 'goal' && e.team === 'away')

  return (
    <div className="match-sim">
      {phase === 'idle' ? (
        <div className="match-preidle">
          <span className="match-preidle-eyebrow">{drawFinished ? 'KICK-OFF' : '대진 확정'}</span>
          <div className="match-preidle-vs">
            <div className="match-preidle-team">
              {homeFlag && <span className="match-preidle-flag">{homeFlag}</span>}
              <span className="match-preidle-side">우리 팀</span>
            </div>
            <span className="match-preidle-divider">VS</span>
            <div className="match-preidle-team">
              {awayFlag && <span className="match-preidle-flag">{awayFlag}</span>}
              <span className="match-preidle-side">{awayTeamName}</span>
            </div>
          </div>
          {homeRating && opponentRating && (
            <div className={`match-preidle-compare ${drawFinished ? 'shown' : ''}`}>
              <RatingCompareRows homeRating={homeRating} opponentRating={opponentRating} />
            </div>
          )}
          <p className={`match-preidle-hint ${drawFinished ? 'shown' : ''}`}>
            킥오프 준비 완료 — 전술을 확인했다면 경기를 시작하세요.
          </p>
          <button
            type="button"
            className={`pill active match-start-btn ${drawFinished ? 'shown' : ''}`}
            onClick={() => drawFinished && start()}
          >
            ⚽ 경기 시작
          </button>
          {onGoToTactics && (
            <button
              type="button"
              className={`match-preidle-tactics-btn ${drawFinished ? 'shown' : ''}`}
              onClick={() => drawFinished && onGoToTactics()}
            >
              🎛️ 전술 설정
            </button>
          )}

          {!drawFinished && (
            <div className={`draw-modal-backdrop ${drawClosing ? 'closing' : ''}`}>
              <div className={`draw-modal ${drawClosing ? 'closing' : ''}`}>
                <span className="draw-modal-eyebrow">
                  {drawAllRevealed ? `${drawGroupName ?? '조'} 편성 확정!` : `${drawGroupName ?? '조'} 추첨 중...`}
                </span>
                <div className="draw-modal-drum">
                  <span className="draw-modal-drum-ring" />
                  {drawSpinning &&
                    Array.from({ length: 7 }, (_, i) => <span key={i} className={`draw-modal-orbit-ball b${i}`} />)}
                  <span key={drawRevealed} className={`draw-modal-drum-core ${!drawSpinning ? 'flash' : ''}`}>
                    ⚽
                  </span>
                </div>
                <div className="draw-modal-group-grid">
                  {groupTeams.map((t, i) => {
                    const revealed = i === 0 || i <= drawRevealed
                    return (
                      <div
                        key={`${t.name}-${i}`}
                        className={`draw-modal-slot ${revealed ? 'revealed' : ''} ${i === 0 ? 'is-user' : ''}`}
                      >
                        {revealed ? (
                          <>
                            <span className="draw-modal-slot-flag">{t.flag ?? '🏳️'}</span>
                            <span className="draw-modal-slot-name">{t.name}</span>
                            <span className="draw-modal-slot-tag">
                              {i === 0 ? '우리 팀' : t.matchday ? `${t.matchday}차전` : ' '}
                            </span>
                          </>
                        ) : (
                          <span className="draw-modal-slot-placeholder">?</span>
                        )}
                      </div>
                    )
                  })}
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          <div className="match-scoreboard">
            <span>우리 팀</span>
            <span className="score">{homeGoals} : {awayGoals}</span>
            <span>{awayTeamName}</span>
          </div>
          <MatchClockBar minute={minute} homeGoalScorers={homeGoalScorers} awayGoalScorers={awayGoalScorers} />
        </>
      )}

      {phase !== 'idle' && (
        <div className="match-log">
          {log
            .filter((e) => e.type !== 'chance')
            .slice()
            .reverse()
            .map((e, i) => (
              <MatchLogLine key={i} e={e} />
            ))}
        </div>
      )}

      {phase === 'finished' && (
        <>
          <p className="match-final">{finalResultText()}</p>
          <MatchReport log={log} homeGoals={homeGoals} awayGoals={awayGoals} awayTeamName={awayTeamName} />
        </>
      )}

      {overlayOpen && (
        <div className="match-overlay">
          <div className="match-overlay-inner">
            <div className="match-live-main">
              <div className="match-scoreboard">
                <span>우리 팀</span>
                <span className="score">{homeGoals} : {awayGoals}</span>
                <span>{awayTeamName}</span>
              </div>
              <MatchClockBar minute={minute} homeGoalScorers={homeGoalScorers} awayGoalScorers={awayGoalScorers} />

              {phase === 'penalties' ? (
                <PenaltyShootout awayTeamName={awayTeamName} onComplete={handleShootoutComplete} />
              ) : (
                <MatchPitchAnimation
                  homeLineup={activeLineup}
                  awayLineup={awayLineup}
                  homeFormation={homeFormation}
                  awayFormation={awayFormation}
                  lastEvent={lastEvent}
                  finished={phase === 'finished'}
                  finalScoreText={`${homeGoals} : ${awayGoals}`}
                  halftimePaused={halftimePaused}
                  frozen={subPanelOpen}
                />
              )}

              {halftimePaused && (
                <div className="halftime-banner">
                  <p className="halftime-title">🟨 전반 종료</p>
                  <p className="halftime-score">
                    {homeGoals} : {awayGoals}
                  </p>
                  <p className="halftime-hint">교체나 전술 변경이 필요하면 지금 지시하세요.</p>
                  <button type="button" className="pill active" onClick={resumeSecondHalf}>
                    후반 시작 →
                  </button>
                </div>
              )}

              {phase === 'finished' && (
                <>
                  <p className="match-final">{finalResultText()}</p>
                  <button type="button" className="pill active" onClick={() => setOverlayOpen(false)}>
                    결과 자세히 보기
                  </button>
                </>
              )}
            </div>

            {phase !== 'penalties' && (
              <div className="match-live-side-left">
                {phase === 'playing' && (
                  <MomentumBar log={log} minute={minute} homeFlag={homeFlag} awayFlag={awayFlag} />
                )}
                {tacticControls}
                <div className="match-ticker">
                  {log
                    .filter((e) => e.type !== 'chance' && e.type !== 'goal')
                    .slice()
                    .reverse()
                    .map((e, i) => (
                      <MatchLogLine key={i} e={e} />
                    ))}
                </div>
              </div>
            )}

            {phase !== 'penalties' && (
              <div className="match-live-ratings">
                {subControls}
                <MatchRatingsPanel
                  homeRoster={activeLineup}
                  awayRoster={awayLineup}
                  awayTeamName={awayTeamName}
                  homeFlag={homeFlag}
                  awayFlag={awayFlag}
                  log={log}
                  minute={minute}
                />
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
