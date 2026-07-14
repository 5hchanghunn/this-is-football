import { useEffect, useMemo, useRef, useState } from 'react'
import type { Player } from './types'
import type { MatchEvent } from './matchEngine'
import { FORMATION_COORDS, type SlotCoord } from './formations'
import './MatchPitchAnimation.css'

interface MatchPitchAnimationProps {
  homeLineup: Player[]
  awayLineup: Player[]
  homeFormation: string
  awayFormation: string
  lastEvent: MatchEvent | null
}

interface Pos {
  x: number
  y: number
}

type Owner = { team: 'home' | 'away'; index: number }

const WANDER_MS = 1100
const RADIUS_X = 9
const RADIUS_Y = 7

function jitterFrom(slot: SlotCoord): Pos {
  return {
    x: clamp(slot.x + (Math.random() * 2 - 1) * RADIUS_X, 6, 94),
    y: clamp(slot.y + (Math.random() * 2 - 1) * RADIUS_Y, 6, 94),
  }
}

export default function MatchPitchAnimation({
  homeLineup,
  awayLineup,
  homeFormation,
  awayFormation,
  lastEvent,
}: MatchPitchAnimationProps) {
  const homeSlots = useMemo(() => FORMATION_COORDS[homeFormation] ?? FORMATION_COORDS['4-3-3'], [homeFormation])
  const awaySlots = useMemo(() => {
    const base = FORMATION_COORDS[awayFormation] ?? FORMATION_COORDS['4-3-3']
    return base.map((s) => ({ ...s, y: 100 - s.y }))
  }, [awayFormation])

  const [homePos, setHomePos] = useState<Pos[]>(() => homeSlots.map(jitterFrom))
  const [awayPos, setAwayPos] = useState<Pos[]>(() => awaySlots.map(jitterFrom))
  const [ball, setBall] = useState<Pos>({ x: 50, y: 50 })
  const [owner, setOwner] = useState<Owner>({ team: 'home', index: 5 })

  const homePosRef = useRef(homePos)
  const awayPosRef = useRef(awayPos)
  const ownerRef = useRef(owner)
  const eventAnimatingRef = useRef(false)
  const resetTimerRef = useRef<number | null>(null)
  const wanderTimerRef = useRef<number | null>(null)

  homePosRef.current = homePos
  awayPosRef.current = awayPos
  ownerRef.current = owner

  // reset formations when the team/formation changes (e.g. new match)
  useEffect(() => {
    setHomePos(homeSlots.map(jitterFrom))
  }, [homeSlots])
  useEffect(() => {
    setAwayPos(awaySlots.map(jitterFrom))
  }, [awaySlots])

  useEffect(() => {
    wanderTimerRef.current = window.setInterval(() => {
      const nextHome = homeSlots.map(jitterFrom)
      const nextAway = awaySlots.map(jitterFrom)
      setHomePos(nextHome)
      setAwayPos(nextAway)

      if (eventAnimatingRef.current) return

      // pass the ball: mostly to a nearby teammate, sometimes turn it over
      const cur = ownerRef.current
      const teamSize = cur.team === 'home' ? nextHome.length : nextAway.length
      const switchTeam = Math.random() < 0.28
      const nextTeam: 'home' | 'away' = switchTeam ? (cur.team === 'home' ? 'away' : 'home') : cur.team
      const nextTeamSize = nextTeam === 'home' ? nextHome.length : nextAway.length
      const nextIndex = switchTeam
        ? Math.floor(Math.random() * nextTeamSize)
        : clamp(cur.index + Math.floor(Math.random() * 5) - 2, 0, teamSize - 1)

      const targetPos = nextTeam === 'home' ? nextHome[nextIndex] : nextAway[nextIndex]
      if (targetPos) {
        setOwner({ team: nextTeam, index: nextIndex })
        setBall(targetPos)
      }
    }, WANDER_MS)
    return () => {
      if (wanderTimerRef.current) window.clearInterval(wanderTimerRef.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeSlots, awaySlots])

  useEffect(() => {
    if (!lastEvent) return
    if (resetTimerRef.current) window.clearTimeout(resetTimerRef.current)

    if (lastEvent.type === 'goal' || lastEvent.type === 'chance') {
      eventAnimatingRef.current = true
      const depth = lastEvent.type === 'goal' ? 8 : 18
      const target = lastEvent.team === 'home' ? { x: 50, y: depth } : { x: 50, y: 100 - depth }
      setBall(target)
      const holdMs = lastEvent.type === 'goal' ? 900 : 700
      resetTimerRef.current = window.setTimeout(() => {
        eventAnimatingRef.current = false
      }, holdMs)
    }
  }, [lastEvent])

  return (
    <div className="anim-pitch">
      <div className="anim-pitch-center-line" />
      <div className="anim-pitch-center-circle" />
      <div className="anim-pitch-goal anim-pitch-goal-top" />
      <div className="anim-pitch-goal anim-pitch-goal-bottom" />

      {homePos.map((pos, i) => {
        const p = homeLineup[i]
        if (!p) return null
        return (
          <div
            key={`h-${p.id}`}
            className="anim-dot anim-dot-home"
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            title={p.name}
          >
            {p.number}
          </div>
        )
      })}

      {awayPos.map((pos, i) => {
        const p = awayLineup[i]
        if (!p) return null
        return (
          <div
            key={`a-${p.id}`}
            className="anim-dot anim-dot-away"
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            title={p.name}
          >
            {p.number}
          </div>
        )
      })}

      <div className="anim-ball" style={{ left: `${ball.x}%`, top: `${ball.y}%` }} />
    </div>
  )
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
