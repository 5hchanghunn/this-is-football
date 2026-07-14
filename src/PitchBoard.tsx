import { useState } from 'react'
import type { Player } from './types'
import { FORMATION_COORDS } from './formations'
import './PitchBoard.css'

type DragSource = { kind: 'slot'; index: number } | { kind: 'bench'; playerId: string }

interface PitchBoardProps {
  formation: string
  lineup: (Player | null)[]
  bench: Player[]
  onChange: (lineup: (Player | null)[], bench: Player[]) => void
}

function PlayerToken({ player, compact }: { player: Player; compact?: boolean }) {
  return (
    <div className={`player-token ${compact ? 'compact' : ''}`}>
      <span className="token-number">{player.number}</span>
      <span className="token-name">{player.name}</span>
    </div>
  )
}

export default function PitchBoard({ formation, lineup, bench, onChange }: PitchBoardProps) {
  const coords = FORMATION_COORDS[formation] ?? FORMATION_COORDS['4-3-3']
  const [dragSource, setDragSource] = useState<DragSource | null>(null)
  const [overIndex, setOverIndex] = useState<number | null>(null)

  function handleDropOnSlot(targetIndex: number) {
    if (!dragSource) return
    const nextLineup = [...lineup]
    const nextBench = [...bench]

    if (dragSource.kind === 'slot') {
      const from = dragSource.index
      if (from === targetIndex) {
        setDragSource(null)
        setOverIndex(null)
        return
      }
      const tmp = nextLineup[targetIndex]
      nextLineup[targetIndex] = nextLineup[from]
      nextLineup[from] = tmp
    } else {
      const benchIdx = nextBench.findIndex((p) => p.id === dragSource.playerId)
      if (benchIdx === -1) return
      const incoming = nextBench[benchIdx]
      const outgoing = nextLineup[targetIndex]
      nextLineup[targetIndex] = incoming
      nextBench.splice(benchIdx, 1)
      if (outgoing) nextBench.push(outgoing)
    }

    onChange(nextLineup, nextBench)
    setDragSource(null)
    setOverIndex(null)
  }

  function handleDropOnBench() {
    if (!dragSource || dragSource.kind !== 'slot') {
      setDragSource(null)
      return
    }
    const nextLineup = [...lineup]
    const player = nextLineup[dragSource.index]
    if (!player) {
      setDragSource(null)
      return
    }
    nextLineup[dragSource.index] = null
    onChange(nextLineup, [...bench, player])
    setDragSource(null)
    setOverIndex(null)
  }

  return (
    <div className="pitch-board-wrap">
      <div className="pitch">
        <div className="pitch-center-line" />
        <div className="pitch-center-circle" />
        <div className="pitch-goal pitch-goal-top" />
        <div className="pitch-goal pitch-goal-bottom" />
        {coords.map((slot, i) => {
          const player = lineup[i]
          return (
            <div
              key={i}
              className={`pitch-slot ${overIndex === i ? 'drag-over' : ''} ${player ? '' : 'empty'}`}
              style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
              onDragOver={(e) => {
                e.preventDefault()
                setOverIndex(i)
              }}
              onDragLeave={() => setOverIndex((cur) => (cur === i ? null : cur))}
              onDrop={(e) => {
                e.preventDefault()
                handleDropOnSlot(i)
              }}
            >
              {player ? (
                <div
                  draggable
                  onDragStart={() => setDragSource({ kind: 'slot', index: i })}
                >
                  <PlayerToken player={player} />
                </div>
              ) : (
                <div className="slot-placeholder">{slot.position}</div>
              )}
            </div>
          )
        })}
      </div>

      <div
        className="bench-pool"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault()
          handleDropOnBench()
        }}
      >
        <h3>벤치 (여기로 드래그하면 교체)</h3>
        <div className="bench-list">
          {bench.map((p) => (
            <div
              key={p.id}
              draggable
              onDragStart={() => setDragSource({ kind: 'bench', playerId: p.id })}
            >
              <PlayerToken player={p} compact />
            </div>
          ))}
          {bench.length === 0 && <p className="bench-empty">벤치가 비어 있습니다</p>}
        </div>
      </div>
    </div>
  )
}
