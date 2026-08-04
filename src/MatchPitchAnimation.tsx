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
  finished?: boolean
  finalScoreText?: string
  /** Half-time: players stop wandering and walk off toward the tunnel until play resumes. */
  halftimePaused?: boolean
  /** Sim is paused for a manager decision (e.g. picking a sub) — freeze everyone
   * in place without the half-time walk-off. */
  frozen?: boolean
}

interface Pos {
  x: number
  y: number
}

type Owner = { team: 'home' | 'away'; index: number }
type GoalFlash = { team: 'home' | 'away'; text: string }

const POSITION_TICK_MS = 220
const PASS_MS = 900
const RADIUS_X = 11
const RADIUS_Y = 9
// goalkeepers stay close to their line — a much tighter wander box than outfield players
const GK_RADIUS_X = 4
const GK_RADIUS_Y = 3
const CENTER: Pos = { x: 50, y: 50 }
const TRAIL_LEN = 3
const STEP_MAX_SPEED = 2.6
const GK_STEP_MAX_SPEED = 1
const STEP_ACCEL = 1.1

interface Vel {
  vx: number
  vy: number
}

function radiusFor(slot: SlotCoord): { rx: number; ry: number } {
  return slot.position === 'GK' ? { rx: GK_RADIUS_X, ry: GK_RADIUS_Y } : { rx: RADIUS_X, ry: RADIUS_Y }
}

function jitterFrom(slot: SlotCoord): Pos {
  const { rx, ry } = radiusFor(slot)
  return {
    x: clamp(slot.x + (Math.random() * 2 - 1) * rx, 6, 94),
    y: clamp(slot.y + (Math.random() * 2 - 1) * ry, 6, 94),
  }
}

// Momentum-based wander step: velocity drifts by a small random perturbation each
// tick (instead of resampling a brand-new random point), so consecutive positions
// stay correlated and read as one continuous meander rather than a sequence of
// disconnected teleports. Softly bounces off the radius around the formation slot —
// goalkeepers get a much tighter box so they don't wander out of their own goal.
function stepPlayer(pos: Pos, vel: Vel, slot: SlotCoord): { pos: Pos; vel: Vel } {
  const { rx, ry } = radiusFor(slot)
  const maxSpeed = slot.position === 'GK' ? GK_STEP_MAX_SPEED : STEP_MAX_SPEED
  let vx = vel.vx + (Math.random() * 2 - 1) * STEP_ACCEL
  let vy = vel.vy + (Math.random() * 2 - 1) * STEP_ACCEL
  const speed = Math.hypot(vx, vy)
  if (speed > maxSpeed) {
    vx = (vx / speed) * maxSpeed
    vy = (vy / speed) * maxSpeed
  }
  let nx = pos.x + vx
  let ny = pos.y + vy
  const dx = nx - slot.x
  const dy = ny - slot.y
  if (Math.abs(dx) > rx) {
    nx = slot.x + Math.sign(dx) * rx
    vx *= -0.4
  }
  if (Math.abs(dy) > ry) {
    ny = slot.y + Math.sign(dy) * ry
    vy *= -0.4
  }
  return { pos: { x: clamp(nx, 6, 94), y: clamp(ny, 6, 94) }, vel: { vx, vy } }
}

export default function MatchPitchAnimation({
  homeLineup,
  awayLineup,
  homeFormation,
  awayFormation,
  lastEvent,
  finished = false,
  finalScoreText = '',
  halftimePaused = false,
  frozen = false,
}: MatchPitchAnimationProps) {
  const homeSlots = useMemo(() => FORMATION_COORDS[homeFormation] ?? FORMATION_COORDS['4-3-3'], [homeFormation])
  const awaySlots = useMemo(() => {
    const base = FORMATION_COORDS[awayFormation] ?? FORMATION_COORDS['4-3-3']
    return base.map((s) => ({ ...s, y: 100 - s.y }))
  }, [awayFormation])

  const [homePos, setHomePos] = useState<Pos[]>(() => homeSlots.map(jitterFrom))
  const [awayPos, setAwayPos] = useState<Pos[]>(() => awaySlots.map(jitterFrom))
  const [ball, setBall] = useState<Pos>(CENTER)
  const [ballTrail, setBallTrail] = useState<Pos[]>([])
  const [owner, setOwner] = useState<Owner>({ team: 'home', index: 5 })
  const [goalFlash, setGoalFlash] = useState<GoalFlash | null>(null)
  const [pitchPulse, setPitchPulse] = useState(false)

  const ownerRef = useRef(owner)
  const ballRef = useRef<Pos>(CENTER)
  const eventAnimatingRef = useRef(false)
  const timersRef = useRef<number[]>([])
  const homePosRef = useRef<Pos[]>(homePos)
  const awayPosRef = useRef<Pos[]>(awayPos)
  const homeVelRef = useRef<Vel[]>(homeSlots.map(() => ({ vx: 0, vy: 0 })))
  const awayVelRef = useRef<Vel[]>(awaySlots.map(() => ({ vx: 0, vy: 0 })))
  const wasHalftimeRef = useRef(false)

  ownerRef.current = owner

  function clearScheduledTimers() {
    timersRef.current.forEach((id) => window.clearTimeout(id))
    timersRef.current = []
  }

  // trail is opt-in: only shot sequences (goal/chance) leave a streak, normal
  // passing during wander stays clean so it doesn't read as a second ball
  function moveBall(next: Pos, opts: { trail?: boolean; resetTrail?: boolean } = {}) {
    if (opts.resetTrail) {
      setBallTrail([])
    } else if (opts.trail) {
      setBallTrail((prev) => [ballRef.current, ...prev].slice(0, TRAIL_LEN))
    }
    ballRef.current = next
    setBall(next)
  }

  // reset formations when the team/formation changes (e.g. new match)
  useEffect(() => {
    const initial = homeSlots.map(jitterFrom)
    homePosRef.current = initial
    homeVelRef.current = homeSlots.map(() => ({ vx: 0, vy: 0 }))
    setHomePos(initial)
  }, [homeSlots])
  useEffect(() => {
    const initial = awaySlots.map(jitterFrom)
    awayPosRef.current = initial
    awayVelRef.current = awaySlots.map(() => ({ vx: 0, vy: 0 }))
    setAwayPos(initial)
  }, [awaySlots])

  // Fast, frequent position ticks: every player takes a small momentum-based step
  // each cycle — this is what makes the wander read as continuous drift instead of
  // periodic teleports. The ball itself is NOT synced here; syncing it every tick
  // made it chase a constantly-moving target and looked like erratic flicking.
  useEffect(() => {
    if (finished || halftimePaused || frozen) return
    const id = window.setInterval(() => {
      const nextHome = homeSlots.map((slot, i) => {
        const cur = homePosRef.current[i] ?? jitterFrom(slot)
        const vel = homeVelRef.current[i] ?? { vx: 0, vy: 0 }
        const stepped = stepPlayer(cur, vel, slot)
        homeVelRef.current[i] = stepped.vel
        return stepped.pos
      })
      const nextAway = awaySlots.map((slot, i) => {
        const cur = awayPosRef.current[i] ?? jitterFrom(slot)
        const vel = awayVelRef.current[i] ?? { vx: 0, vy: 0 }
        const stepped = stepPlayer(cur, vel, slot)
        awayVelRef.current[i] = stepped.vel
        return stepped.pos
      })
      homePosRef.current = nextHome
      awayPosRef.current = nextAway
      setHomePos(nextHome)
      setAwayPos(nextAway)
    }, POSITION_TICK_MS)
    return () => window.clearInterval(id)
  }, [homeSlots, awaySlots, finished, halftimePaused, frozen])

  // Slower cadence: decide who currently "has" the ball — mostly a nearby
  // teammate, sometimes a turnover — and move the ball to them right then. Doing
  // this on the slow cadence (instead of every fast position tick) gives each
  // pass room to glide and settle before the next one, reading as deliberate
  // passing instead of the ball nervously flicking between wandering players.
  useEffect(() => {
    if (finished || halftimePaused || frozen) return
    const id = window.setInterval(() => {
      if (eventAnimatingRef.current) return
      const cur = ownerRef.current
      const teamSize = cur.team === 'home' ? homeSlots.length : awaySlots.length
      const switchTeam = Math.random() < 0.28
      const nextTeam: 'home' | 'away' = switchTeam ? (cur.team === 'home' ? 'away' : 'home') : cur.team
      const nextTeamSize = nextTeam === 'home' ? homeSlots.length : awaySlots.length
      const nextIndex = switchTeam
        ? Math.floor(Math.random() * nextTeamSize)
        : clamp(cur.index + Math.floor(Math.random() * 5) - 2, 0, teamSize - 1)
      setOwner({ team: nextTeam, index: nextIndex })
      const pos = nextTeam === 'home' ? homePosRef.current[nextIndex] : awayPosRef.current[nextIndex]
      if (pos) moveBall(pos)
    }, PASS_MS)
    return () => window.clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [homeSlots, awaySlots, finished, halftimePaused, frozen])

  useEffect(() => {
    if (finished) {
      clearScheduledTimers()
      eventAnimatingRef.current = true
      setGoalFlash(null)
      moveBall(CENTER, { resetTrail: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished])

  // Half-time: everyone walks off toward the tunnel (home exits right, away exits
  // left, both clipped by the pitch's own overflow:hidden) and comes back to a
  // fresh formation spread once the second half kicks off.
  useEffect(() => {
    if (halftimePaused) {
      wasHalftimeRef.current = true
      setHomePos(homeSlots.map(() => ({ x: 108, y: 50 })))
      setAwayPos(awaySlots.map(() => ({ x: -8, y: 50 })))
      moveBall(CENTER, { resetTrail: true })
    } else if (wasHalftimeRef.current) {
      wasHalftimeRef.current = false
      const freshHome = homeSlots.map(jitterFrom)
      const freshAway = awaySlots.map(jitterFrom)
      homePosRef.current = freshHome
      awayPosRef.current = freshAway
      setHomePos(freshHome)
      setAwayPos(freshAway)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [halftimePaused])

  useEffect(() => {
    if (!lastEvent) return
    clearScheduledTimers()
    setGoalFlash(null)

    if (lastEvent.type === 'goal') {
      eventAnimatingRef.current = true
      const midX = clamp(50 + (Math.random() * 2 - 1) * 26, 18, 82)
      const midY = lastEvent.team === 'home' ? 56 : 44
      const buildX = clamp(50 + (Math.random() * 2 - 1) * 20, 25, 75)
      const buildY = lastEvent.team === 'home' ? 24 : 76
      const target = {
        x: clamp(50 + (Math.random() * 2 - 1) * 10, 40, 60),
        y: lastEvent.team === 'home' ? 6 : 94,
      }

      // a short passing sequence up the pitch before the shot, instead of one big teleport
      moveBall({ x: midX, y: midY }, { trail: true })
      timersRef.current.push(window.setTimeout(() => moveBall({ x: buildX, y: buildY }, { trail: true }), 260))
      timersRef.current.push(window.setTimeout(() => moveBall(target, { trail: true }), 520))

      // ball arrives in the net: camera pulse + celebration takes over
      timersRef.current.push(
        window.setTimeout(() => {
          setPitchPulse(true)
          const scorer = lastEvent.scorerName ?? ''
          const text = lastEvent.team === 'home' ? `${scorer} 득점!` : `상대팀 ${scorer} 득점`
          setGoalFlash({ team: lastEvent.team, text })
        }, 820),
      )
      timersRef.current.push(window.setTimeout(() => setPitchPulse(false), 1140))
      // celebration ends, ball returns to center for kickoff
      timersRef.current.push(
        window.setTimeout(() => {
          setGoalFlash(null)
          moveBall(CENTER, { resetTrail: true })
        }, 2200),
      )
      // resume normal play once the ball has glided back to center
      timersRef.current.push(
        window.setTimeout(() => {
          eventAnimatingRef.current = false
        }, 2600),
      )
    } else if (lastEvent.type === 'chance') {
      eventAnimatingRef.current = true
      const midX = clamp(50 + (Math.random() * 2 - 1) * 26, 18, 82)
      const midY = lastEvent.team === 'home' ? 58 : 42
      const buildX = clamp(50 + (Math.random() * 2 - 1) * 22, 25, 75)
      const buildY = lastEvent.team === 'home' ? 28 : 72
      const attackY = lastEvent.team === 'home' ? 9 : 91
      const deflectY = lastEvent.team === 'home' ? 24 : 76
      const deflectX = clamp(50 + (Math.random() * 2 - 1) * 30, 15, 85)

      // a short passing sequence up the pitch before the shot, instead of one big teleport
      moveBall({ x: midX, y: midY }, { trail: true })
      timersRef.current.push(window.setTimeout(() => moveBall({ x: buildX, y: buildY }, { trail: true }), 230))
      timersRef.current.push(window.setTimeout(() => moveBall({ x: 50, y: attackY }, { trail: true }), 460))
      timersRef.current.push(
        window.setTimeout(() => {
          setPitchPulse(true)
          moveBall({ x: deflectX, y: deflectY }, { trail: true })
        }, 700),
      )
      timersRef.current.push(window.setTimeout(() => setPitchPulse(false), 920))
      timersRef.current.push(
        window.setTimeout(() => {
          moveBall(CENTER, { resetTrail: true })
        }, 1200),
      )
      timersRef.current.push(
        window.setTimeout(() => {
          eventAnimatingRef.current = false
        }, 1500),
      )
    }
  }, [lastEvent])

  useEffect(() => clearScheduledTimers, [])

  return (
    <div className={`anim-pitch ${pitchPulse ? 'pulse' : ''}`}>
      <div className="anim-pitch-center-line" />
      <div className="anim-pitch-center-circle" />
      <div className="anim-pitch-goal anim-pitch-goal-top" />
      <div className="anim-pitch-goal anim-pitch-goal-bottom" />

      {homePos.map((pos, i) => {
        const p = homeLineup[i]
        if (!p) return null
        const isOwner = owner.team === 'home' && owner.index === i
        return (
          <div
            key={`h-${p.id}`}
            className={`anim-dot anim-dot-home ${isOwner ? 'anim-dot-owner' : ''}`}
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
        const isOwner = owner.team === 'away' && owner.index === i
        return (
          <div
            key={`a-${p.id}`}
            className={`anim-dot anim-dot-away ${isOwner ? 'anim-dot-owner' : ''}`}
            style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
            title={p.name}
          >
            {p.number}
          </div>
        )
      })}

      {ballTrail.map((pos, i) => (
        <div
          key={`trail-${i}`}
          className="anim-ball-trail"
          style={{
            left: `${pos.x}%`,
            top: `${pos.y}%`,
            opacity: 0.22 - i * 0.07,
            width: `${7 - i * 1.6}px`,
            height: `${7 - i * 1.6}px`,
          }}
        />
      ))}

      <div className={`anim-ball ${goalFlash ? 'scored' : ''}`} style={{ left: `${ball.x}%`, top: `${ball.y}%` }} />

      {goalFlash && !finished && (
        <div className={`goal-flash goal-flash-${goalFlash.team}`}>
          <span className="goal-flash-title">GOAL</span>
          <span className="goal-flash-sub">{goalFlash.text}</span>
        </div>
      )}

      {finished && (
        <div className="fulltime-flash">
          <span className="fulltime-whistle">🔚</span>
          <span className="fulltime-title">FULL TIME</span>
          <span className="fulltime-sub">{finalScoreText}</span>
        </div>
      )}
    </div>
  )
}

function clamp(v: number, min: number, max: number) {
  return Math.max(min, Math.min(max, v))
}
