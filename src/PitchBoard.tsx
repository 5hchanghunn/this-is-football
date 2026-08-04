import { useRef, useState } from 'react'
import type { Player } from './types'
import './PitchBoard.css'

export interface LineupSlot {
  player: Player
  x: number
  y: number
}

type DragSource = { kind: 'lineup'; playerId: string } | { kind: 'bench'; playerId: string }

interface PitchBoardProps {
  lineup: LineupSlot[]
  bench: Player[]
  onChange: (lineup: LineupSlot[], bench: Player[]) => void
  hideBench?: boolean
  /** Illustrative-only tactical intensity (-6..6, negative = attacking / higher line,
   * positive = defensive / deeper block). Rendered as an animated arrow overlay instead
   * of moving the actual player tokens. */
  tacticShift?: number
  /** When true, formation slots are fixed — no dragging/repositioning/swapping.
   * Positions can only be edited from the custom-tactic creation modal. */
  locked?: boolean
  /** Tap a token to inspect that player elsewhere on the page (e.g. highlight
   * their card in the squad list) — works whether or not the board is locked. */
  onSelectPlayer?: (playerId: string) => void
  selectedPlayerId?: string | null
}

function clampPct(v: number) {
  return Math.max(4, Math.min(96, v))
}

function PlayerToken({ player, compact, selected }: { player: Player; compact?: boolean; selected?: boolean }) {
  return (
    <div className={`player-token ${compact ? 'compact' : ''} ${selected ? 'selected' : ''}`}>
      <span className="token-number">{player.number}</span>
      <span className="token-name">{player.name}</span>
    </div>
  )
}

function TacticArrowOverlay({ shift }: { shift: number }) {
  if (Math.abs(shift) < 0.5) return null
  const direction = shift < 0 ? 'up' : 'down'
  const intensity = Math.max(0.35, Math.min(1, Math.abs(shift) / 6))
  const label = direction === 'up' ? '공격 라인 상승' : '수비 라인 하강'
  return (
    <div className={`tactic-arrow-overlay ${direction}`} style={{ opacity: intensity }}>
      <span className="tactic-arrow-chevron" style={{ animationDelay: '0s' }} />
      <span className="tactic-arrow-chevron" style={{ animationDelay: '0.18s' }} />
      <span className="tactic-arrow-chevron" style={{ animationDelay: '0.36s' }} />
      <span className="tactic-arrow-label">{label}</span>
    </div>
  )
}

export default function PitchBoard({
  lineup,
  bench,
  onChange,
  hideBench = false,
  tacticShift = 0,
  locked = false,
  onSelectPlayer,
  selectedPlayerId = null,
}: PitchBoardProps) {
  const [dragSource, setDragSource] = useState<DragSource | null>(null)
  const [overPlayerId, setOverPlayerId] = useState<string | null>(null)
  const pitchRef = useRef<HTMLDivElement | null>(null)

  function swapOrSub(targetPlayerId: string) {
    if (!dragSource) return
    if (dragSource.kind === 'lineup') {
      if (dragSource.playerId === targetPlayerId) {
        setDragSource(null)
        setOverPlayerId(null)
        return
      }
      const nextLineup = lineup.map((slot) => ({ ...slot }))
      const from = nextLineup.find((s) => s.player.id === dragSource.playerId)!
      const to = nextLineup.find((s) => s.player.id === targetPlayerId)!
      const tmpX = from.x
      const tmpY = from.y
      from.x = to.x
      from.y = to.y
      to.x = tmpX
      to.y = tmpY
      onChange(nextLineup, bench)
    } else {
      const benchIdx = bench.findIndex((p) => p.id === dragSource.playerId)
      if (benchIdx === -1) return
      const incoming = bench[benchIdx]
      const outSlot = lineup.find((s) => s.player.id === targetPlayerId)!
      const nextLineup = lineup.map((slot) =>
        slot.player.id === targetPlayerId ? { player: incoming, x: slot.x, y: slot.y } : slot,
      )
      const nextBench = bench.filter((_, i) => i !== benchIdx).concat([outSlot.player])
      onChange(nextLineup, nextBench)
    }
    setDragSource(null)
    setOverPlayerId(null)
  }

  function handleDropOnPitch(e: React.DragEvent) {
    e.preventDefault()
    if (!dragSource || !pitchRef.current) {
      setDragSource(null)
      return
    }
    const rect = pitchRef.current.getBoundingClientRect()
    const x = clampPct(((e.clientX - rect.left) / rect.width) * 100)
    const y = clampPct(((e.clientY - rect.top) / rect.height) * 100)

    if (dragSource.kind === 'lineup') {
      const nextLineup = lineup.map((slot) => (slot.player.id === dragSource.playerId ? { ...slot, x, y } : slot))
      onChange(nextLineup, bench)
    } else if (lineup.length < 11) {
      const benchIdx = bench.findIndex((p) => p.id === dragSource.playerId)
      if (benchIdx !== -1) {
        const incoming = bench[benchIdx]
        const nextLineup = [...lineup, { player: incoming, x, y }]
        const nextBench = bench.filter((_, i) => i !== benchIdx)
        onChange(nextLineup, nextBench)
      }
    }
    setDragSource(null)
    setOverPlayerId(null)
  }

  function handleDropOnBench(e: React.DragEvent) {
    e.preventDefault()
    if (!dragSource || dragSource.kind !== 'lineup') {
      setDragSource(null)
      return
    }
    const slot = lineup.find((s) => s.player.id === dragSource.playerId)
    if (!slot) {
      setDragSource(null)
      return
    }
    const nextLineup = lineup.filter((s) => s.player.id !== dragSource.playerId)
    onChange(nextLineup, [...bench, slot.player])
    setDragSource(null)
    setOverPlayerId(null)
  }

  return (
    <div className="pitch-board-wrap">
      <div
        className="pitch"
        ref={pitchRef}
        onDragOver={locked ? undefined : (e) => e.preventDefault()}
        onDrop={locked ? undefined : handleDropOnPitch}
      >
        <div className="pitch-center-line" />
        <div className="pitch-center-circle" />
        <div className="pitch-goal pitch-goal-top" />
        <div className="pitch-goal pitch-goal-bottom" />
        {lineup.map((slot) => (
          <div
            key={slot.player.id}
            className={`pitch-slot ${overPlayerId === slot.player.id ? 'drag-over' : ''}`}
            style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
            onDragOver={
              locked
                ? undefined
                : (e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    setOverPlayerId(slot.player.id)
                  }
            }
            onDragLeave={locked ? undefined : () => setOverPlayerId((cur) => (cur === slot.player.id ? null : cur))}
            onDrop={
              locked
                ? undefined
                : (e) => {
                    e.preventDefault()
                    e.stopPropagation()
                    swapOrSub(slot.player.id)
                  }
            }
          >
            <div
              draggable={!locked}
              onDragStart={locked ? undefined : () => setDragSource({ kind: 'lineup', playerId: slot.player.id })}
              onClick={() => onSelectPlayer?.(slot.player.id)}
            >
              <PlayerToken player={slot.player} selected={selectedPlayerId === slot.player.id} />
            </div>
          </div>
        ))}
        <TacticArrowOverlay shift={tacticShift} />
        {!locked && lineup.length < 11 && (
          <p className="pitch-hint">벤치 선수를 드래그해서 필드에 배치하세요 ({lineup.length}/11)</p>
        )}
      </div>

      {!hideBench && (
        <div
          className="bench-pool"
          onDragOver={locked ? undefined : (e) => e.preventDefault()}
          onDrop={locked ? undefined : handleDropOnBench}
        >
          <h3>{locked ? '벤치' : '벤치 (여기로 드래그하면 교체)'}</h3>
          <div className="bench-list">
            {bench.map((p) => (
              <div
                key={p.id}
                draggable={!locked}
                onDragStart={locked ? undefined : () => setDragSource({ kind: 'bench', playerId: p.id })}
                onClick={() => onSelectPlayer?.(p.id)}
              >
                <PlayerToken player={p} compact selected={selectedPlayerId === p.id} />
              </div>
            ))}
            {bench.length === 0 && <p className="bench-empty">벤치가 비어 있습니다</p>}
          </div>
        </div>
      )}
    </div>
  )
}
