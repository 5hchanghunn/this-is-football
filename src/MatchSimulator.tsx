import { useEffect, useRef, useState } from 'react'
import type { Player, MatchOutcome } from './types'
import { simulateMatch, type MatchEvent } from './matchEngine'
import './MatchSimulator.css'

interface MatchSimulatorProps {
  homeLineup: Player[]
  awayTeamName: string
  awayLineup: Player[]
  formationModifier?: number
  varianceRange?: number
  onMatchEnd: (outcome: MatchOutcome, homeGoals: number, awayGoals: number) => void
}

const TICK_MS = 70

export default function MatchSimulator({
  homeLineup,
  awayTeamName,
  awayLineup,
  formationModifier = 0,
  varianceRange = 0,
  onMatchEnd,
}: MatchSimulatorProps) {
  const [phase, setPhase] = useState<'idle' | 'playing' | 'finished'>('idle')
  const [minute, setMinute] = useState(0)
  const [log, setLog] = useState<MatchEvent[]>([])
  const [homeGoals, setHomeGoals] = useState(0)
  const [awayGoals, setAwayGoals] = useState(0)
  const eventsRef = useRef<MatchEvent[]>([])
  const revealedRef = useRef(0)
  const intervalRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current)
    }
  }, [])

  function start() {
    if (homeLineup.length < 11) return
    const randomVariance = varianceRange > 0 ? (Math.random() * 2 - 1) * varianceRange : 0
    const result = simulateMatch(homeLineup, awayLineup, formationModifier + randomVariance)
    eventsRef.current = result.events
    revealedRef.current = 0
    setLog([])
    setHomeGoals(0)
    setAwayGoals(0)
    setMinute(0)
    setPhase('playing')

    intervalRef.current = window.setInterval(() => {
      setMinute((m) => {
        const next = m + 1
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

  useEffect(() => {
    if (phase === 'finished') {
      const outcome: MatchOutcome = homeGoals > awayGoals ? 'win' : homeGoals < awayGoals ? 'loss' : 'draw'
      onMatchEnd(outcome, homeGoals, awayGoals)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase])

  return (
    <div className="match-sim">
      <div className="match-scoreboard">
        <span>우리 팀</span>
        <span className="score">{homeGoals} : {awayGoals}</span>
        <span>{awayTeamName}</span>
      </div>
      <div className="match-clock">{minute}'</div>

      {phase === 'idle' && (
        <button type="button" className="pill active" onClick={start}>
          경기 시작
        </button>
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
        <p className="match-final">
          경기 종료! {homeGoals > awayGoals ? '승리했습니다 🎉' : homeGoals < awayGoals ? '패배했습니다' : '무승부입니다'}
        </p>
      )}
    </div>
  )
}
