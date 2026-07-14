import { useEffect, useRef, useState } from 'react'
import type { Player, MatchOutcome } from './types'
import { simulateMatch, type MatchEvent } from './matchEngine'
import MatchPitchAnimation from './MatchPitchAnimation'
import './MatchSimulator.css'

interface MatchSimulatorProps {
  homeLineup: Player[]
  bench: Player[]
  homeFormation: string
  awayTeamName: string
  awayLineup: Player[]
  awayFormation: string
  formationModifier?: number
  varianceRange?: number
  onMatchEnd: (outcome: MatchOutcome, homeGoals: number, awayGoals: number, log: MatchEvent[]) => void
}

const TICK_MS = 70
const MAX_SUBS = 3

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
              <span key={i} className={`report-chip ${e.team}`}>
                {e.minute}' {e.text.replace('⚽ ', '')}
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
  awayTeamName,
  awayLineup,
  awayFormation,
  formationModifier = 0,
  varianceRange = 0,
  onMatchEnd,
}: MatchSimulatorProps) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'finished'>('idle')
  const [overlayOpen, setOverlayOpen] = useState(false)
  const [minute, setMinute] = useState(0)
  const [log, setLog] = useState<MatchEvent[]>([])
  const [lastEvent, setLastEvent] = useState<MatchEvent | null>(null)
  const [homeGoals, setHomeGoals] = useState(0)
  const [awayGoals, setAwayGoals] = useState(0)
  const [activeLineup, setActiveLineup] = useState<Player[]>(homeLineup)
  const [activeBench, setActiveBench] = useState<Player[]>(bench)
  const [subsUsed, setSubsUsed] = useState(0)
  const [subPanelOpen, setSubPanelOpen] = useState(false)
  const [outId, setOutId] = useState('')
  const [inId, setInId] = useState('')

  const eventsRef = useRef<MatchEvent[]>([])
  const revealedRef = useRef(0)
  const intervalRef = useRef<number | null>(null)
  const modifierRef = useRef(0)
  const minuteRef = useRef(0)

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current)
    }
  }, [])

  function start() {
    if (homeLineup.length < 11) return
    const randomVariance = varianceRange > 0 ? (Math.random() * 2 - 1) * varianceRange : 0
    modifierRef.current = formationModifier + randomVariance

    const result = simulateMatch(homeLineup, awayLineup, modifierRef.current)
    eventsRef.current = result.events
    revealedRef.current = 0
    setLog([])
    setLastEvent(null)
    setHomeGoals(0)
    setAwayGoals(0)
    setMinute(0)
    minuteRef.current = 0
    setActiveLineup(homeLineup)
    setActiveBench(bench)
    setSubsUsed(0)
    setPhase('playing')
    setOverlayOpen(true)

    intervalRef.current = window.setInterval(() => {
      setMinute((m) => {
        const next = m + 1
        minuteRef.current = next
        const newlyRevealed: MatchEvent[] = []
        while (
          revealedRef.current < eventsRef.current.length &&
          eventsRef.current[revealedRef.current].minute <= next
        ) {
          newlyRevealed.push(eventsRef.current[revealedRef.current])
          revealedRef.current++
        }
        if (newlyRevealed.length > 0) {
          setLog((prev) => [...prev, ...newlyRevealed])
          setLastEvent(newlyRevealed[newlyRevealed.length - 1])
          for (const ev of newlyRevealed) {
            if (ev.type === 'goal') {
              if (ev.team === 'home') setHomeGoals((g) => g + 1)
              else setAwayGoals((g) => g + 1)
            }
          }
        }
        if (next >= 90) {
          if (intervalRef.current) window.clearInterval(intervalRef.current)
          setPhase('finished')
        }
        return next
      })
    }, TICK_MS)
  }

  function confirmSub() {
    const outPlayer = activeLineup.find((p) => p.id === outId)
    const inPlayer = activeBench.find((p) => p.id === inId)
    if (!outPlayer || !inPlayer || subsUsed >= MAX_SUBS) return

    const newLineup = activeLineup.map((p) => (p.id === outPlayer.id ? inPlayer : p))
    const newBench = activeBench.filter((p) => p.id !== inPlayer.id).concat([outPlayer])

    const continuation = simulateMatch(newLineup, awayLineup, modifierRef.current, minuteRef.current + 1, 90)
    const subEvent: MatchEvent = {
      minute: minuteRef.current,
      type: 'sub',
      team: 'home',
      text: `🔄 교체: ${outPlayer.name} → ${inPlayer.name}`,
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
    setInId('')
  }

  useEffect(() => {
    if (phase === 'finished') {
      const outcome: MatchOutcome = homeGoals > awayGoals ? 'win' : homeGoals < awayGoals ? 'loss' : 'draw'
      onMatchEnd(outcome, homeGoals, awayGoals, log)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  const subControls = phase === 'playing' && (
    <div className="sub-controls">
      <button
        type="button"
        className="pill"
        disabled={subsUsed >= MAX_SUBS}
        onClick={() => setSubPanelOpen((v) => !v)}
      >
        선수 교체 ({MAX_SUBS - subsUsed}회 남음)
      </button>
      {subPanelOpen && (
        <div className="sub-panel">
          <select value={outId} onChange={(e) => setOutId(e.target.value)}>
            <option value="">아웃 선수 선택</option>
            {activeLineup.map((p) => (
              <option key={p.id} value={p.id}>
                {p.position} {p.name}
              </option>
            ))}
          </select>
          <select value={inId} onChange={(e) => setInId(e.target.value)}>
            <option value="">인 선수 선택</option>
            {activeBench.map((p) => (
              <option key={p.id} value={p.id}>
                {p.position} {p.name}
              </option>
            ))}
          </select>
          <button type="button" className="pill active" disabled={!outId || !inId} onClick={confirmSub}>
            교체 확정
          </button>
        </div>
      )}
    </div>
  )

  return (
    <div className="match-sim">
      <div className="match-scoreboard">
        <span>우리 팀</span>
        <span className="score">{homeGoals} : {awayGoals}</span>
        <span>{awayTeamName}</span>
      </div>
      <div className="match-clock">{minute}'</div>

      {phase === 'idle' && (
        <div className="sub-controls">
          <button type="button" className="pill active" onClick={start}>
            경기 시작
          </button>
        </div>
      )}

      {phase !== 'idle' && (
        <div className="match-log">
          {log
            .filter((e) => e.type !== 'chance')
            .slice()
            .reverse()
            .map((e, i) => (
              <div key={i} className={`match-log-item ${e.type} ${e.team}`}>
                <span className="log-minute">{e.minute}'</span> {e.text}
              </div>
            ))}
        </div>
      )}

      {phase === 'finished' && (
        <>
          <p className="match-final">
            경기 종료! {homeGoals > awayGoals ? '승리했습니다 🎉' : homeGoals < awayGoals ? '패배했습니다' : '무승부입니다'}
          </p>
          <MatchReport log={log} homeGoals={homeGoals} awayGoals={awayGoals} awayTeamName={awayTeamName} />
        </>
      )}

      {overlayOpen && (
        <div className="match-overlay">
          <div className="match-overlay-inner">
            <div className="match-scoreboard">
              <span>우리 팀</span>
              <span className="score">{homeGoals} : {awayGoals}</span>
              <span>{awayTeamName}</span>
            </div>
            <div className="match-clock">{minute}'</div>

            <MatchPitchAnimation
              homeLineup={activeLineup}
              awayLineup={awayLineup}
              homeFormation={homeFormation}
              awayFormation={awayFormation}
              lastEvent={lastEvent}
              finished={phase === 'finished'}
              finalScoreText={`${homeGoals} : ${awayGoals}`}
            />

            <div className="match-ticker">
              {log
                .filter((e) => e.type !== 'chance')
                .slice(-3)
                .reverse()
                .map((e, i) => (
                  <div key={i} className={`match-log-item ${e.type} ${e.team}`}>
                    <span className="log-minute">{e.minute}'</span> {e.text}
                  </div>
                ))}
            </div>

            {subControls}

            {phase === 'finished' && (
              <>
                <p className="match-final">
                  경기 종료! {homeGoals > awayGoals ? '승리했습니다 🎉' : homeGoals < awayGoals ? '패배했습니다' : '무승부입니다'}
                </p>
                <button type="button" className="pill active" onClick={() => setOverlayOpen(false)}>
                  결과 자세히 보기
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
