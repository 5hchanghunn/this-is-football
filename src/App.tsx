import { useEffect, useState } from 'react'
import gameData from './data/players.json'
import type { GameData, MatchOutcome, Player } from './types'
import PitchBoard from './PitchBoard'
import MatchSimulator from './MatchSimulator'
import PressConference from './PressConference'
import { computeRating } from './matchEngine'
import { AVAILABLE_FORMATIONS } from './formations'
import './App.css'

const data = gameData as GameData

function StatBar({ label, value }: { label: string; value: number }) {
  return (
    <div className="stat-bar">
      <span className="stat-label">{label}</span>
      <div className="stat-track">
        <div className="stat-fill" style={{ width: `${value}%` }} />
      </div>
      <span className="stat-value">{value}</span>
    </div>
  )
}

function PlayerCard({ player }: { player: Player }) {
  return (
    <div className="player-card">
      <div className="player-card-header">
        <span className="player-position">{player.position}</span>
        <span className="player-number">#{player.number}</span>
      </div>
      <div className="player-name">{player.name}</div>
      <div className="player-condition">컨디션 {player.condition}</div>
      <StatBar label="속도" value={player.stats.pace} />
      <StatBar label="슈팅" value={player.stats.shooting} />
      <StatBar label="패스" value={player.stats.passing} />
      <StatBar label="체력" value={player.stats.stamina} />
      <StatBar label="수비" value={player.stats.defense} />
    </div>
  )
}

function App() {
  const [selectedTeamId, setSelectedTeamId] = useState(data.teams[0].id)
  const [selectedManagerId, setSelectedManagerId] = useState(data.managers[0].id)
  const [lineup, setLineup] = useState<(Player | null)[]>([])
  const [bench, setBench] = useState<Player[]>([])
  const [selectedFormation, setSelectedFormation] = useState(data.teams[0].formation)

  const [managerStats, setManagerStats] = useState({ fanSupport: 50, mediaRelation: 50, squadMorale: 50 })
  const [matchOutcome, setMatchOutcome] = useState<MatchOutcome | null>(null)
  const [matchKey, setMatchKey] = useState(0)
  const [fired, setFired] = useState(false)

  const team = data.teams.find((t) => t.id === selectedTeamId)!
  const manager = data.managers.find((m) => m.id === selectedManagerId)!

  useEffect(() => {
    setLineup(team.players.slice(0, 11))
    setBench(team.players.slice(11))
    setSelectedFormation(team.formation)
  }, [selectedTeamId])

  const allSquadPlayers = [...lineup.filter((p): p is Player => p !== null), ...bench]
  const filledLineup = lineup.filter((p): p is Player => p !== null)

  const opponentIndex = (data.teams.findIndex((t) => t.id === selectedTeamId) + 1) % data.teams.length
  const opponent = data.teams[opponentIndex]

  const isPreferredFormation = selectedFormation === team.formation
  const formationModifier =
    manager.id === 'stubborn'
      ? isPreferredFormation
        ? manager.effects.preferredFormationBonus ?? 0
        : -(manager.effects.otherFormationPenalty ?? 0)
      : 0
  const varianceRange = manager.id === 'improviser' ? manager.effects.lineupVariance ?? 0 : 0

  const opponentRating = computeRating(opponent.players.slice(0, 11))

  function handleMatchEnd(outcome: MatchOutcome) {
    setMatchOutcome(outcome)
  }

  function handlePressComplete(delta: { fanSupport: number; mediaRelation: number; squadMorale: number }) {
    const passiveFanDecay = manager.effects.fanSupportDecayPerMatch ?? 0
    const passiveMediaDecay = manager.effects.mediaRelationDecayPerMatch ?? 0
    setManagerStats((prev) => {
      const next = {
        fanSupport: clamp(prev.fanSupport + delta.fanSupport - passiveFanDecay),
        mediaRelation: clamp(prev.mediaRelation + delta.mediaRelation - passiveMediaDecay),
        squadMorale: clamp(prev.squadMorale + delta.squadMorale + (manager.effects.squadMoraleBonus ?? 0)),
      }
      if (next.fanSupport <= 10) setFired(true)
      return next
    })
  }

  function playAgain() {
    setMatchOutcome(null)
    setMatchKey((k) => k + 1)
  }

  return (
    <div className="app">
      <header className="app-header">
        <h1>내가 축구 감독이라면</h1>
        <p>월드컵 전술 시뮬레이터 · 프로토타입</p>
      </header>

      <section className="manager-meter">
        <div className="meter">
          <span>팬 지지율</span>
          <div className="meter-track"><div className="meter-fill fan" style={{ width: `${managerStats.fanSupport}%` }} /></div>
          <span>{managerStats.fanSupport}</span>
        </div>
        <div className="meter">
          <span>미디어 친밀도</span>
          <div className="meter-track"><div className="meter-fill media" style={{ width: `${managerStats.mediaRelation}%` }} /></div>
          <span>{managerStats.mediaRelation}</span>
        </div>
        <div className="meter">
          <span>선수단 사기</span>
          <div className="meter-track"><div className="meter-fill morale" style={{ width: `${managerStats.squadMorale}%` }} /></div>
          <span>{managerStats.squadMorale}</span>
        </div>
        {fired && <p className="fired-banner">팬 지지율이 바닥났습니다. 경질 위기입니다.</p>}
      </section>

      <section className="team-select">
        <h2>대표팀 선택</h2>
        <div className="pill-row">
          {data.teams.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`pill ${t.id === selectedTeamId ? 'active' : ''}`}
              onClick={() => setSelectedTeamId(t.id)}
            >
              {t.name} ({t.formation})
            </button>
          ))}
        </div>
      </section>

      <section className="manager-select">
        <h2>감독 유형 선택</h2>
        <div className="manager-grid">
          {data.managers.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`manager-card ${m.id === selectedManagerId ? 'active' : ''}`}
              onClick={() => setSelectedManagerId(m.id)}
            >
              <div className="manager-name">{m.name}</div>
              <div className="manager-desc">{m.description}</div>
            </button>
          ))}
        </div>
        <p className="manager-hint">
          인터뷰 스타일: <strong>{manager.interviewStyle}</strong> (
          {data.interviewStyleOptions[manager.interviewStyle].join(', ')})
        </p>
      </section>

      <section className="squad">
        <h2>{team.name} 전술 보드</h2>
        <div className="pill-row">
          {AVAILABLE_FORMATIONS.map((f) => (
            <button
              key={f}
              type="button"
              className={`pill ${f === selectedFormation ? 'active' : ''}`}
              onClick={() => setSelectedFormation(f)}
            >
              {f}
              {f === team.formation ? ' (선호)' : ''}
            </button>
          ))}
        </div>
        <p className="squad-hint">선수를 드래그해서 포지션을 바꾸거나 벤치와 교체하세요.</p>
        {lineup.length > 0 && (
          <PitchBoard
            formation={selectedFormation}
            lineup={lineup}
            bench={bench}
            onChange={(nextLineup, nextBench) => {
              setLineup(nextLineup)
              setBench(nextBench)
            }}
          />
        )}

        <h2>선수 스탯</h2>
        <div className="player-grid">
          {allSquadPlayers.map((p) => (
            <PlayerCard key={p.id} player={p} />
          ))}
        </div>
      </section>

      <section className="match-section">
        <h2>경기 시뮬레이션 vs {opponent.name}</h2>
        {manager.effects.scoutingUnlocked && (
          <p className="squad-hint">
            [스카우팅 리포트] {opponent.name} 공격력 {opponentRating.attack.toFixed(0)} · 수비력{' '}
            {opponentRating.defense.toFixed(0)}
          </p>
        )}
        {filledLineup.length < 11 ? (
          <p className="squad-hint">경기를 시작하려면 필드에 11명을 모두 배치하세요. (현재 {filledLineup.length}명)</p>
        ) : (
          <>
            <MatchSimulator
              key={matchKey}
              homeLineup={filledLineup}
              bench={bench}
              awayTeamName={opponent.name}
              awayLineup={opponent.players.slice(0, 11)}
              formationModifier={formationModifier}
              varianceRange={varianceRange}
              onMatchEnd={handleMatchEnd}
            />
            {manager.id === 'stubborn' && (
              <p className="squad-hint">
                {isPreferredFormation
                  ? `선호 포메이션(${team.formation}) 사용 중 — 능력치 보너스 적용`
                  : `선호 포메이션(${team.formation})이 아님 — 능력치 페널티 적용`}
              </p>
            )}
            {manager.id === 'improviser' && (
              <p className="squad-hint">즉흥땜빵형 감독 — 경기마다 능력치에 랜덤 변수(±{varianceRange})가 적용됩니다.</p>
            )}
            {matchOutcome && (
              <>
                <PressConference
                  key={matchKey}
                  manager={manager}
                  outcome={matchOutcome}
                  onComplete={handlePressComplete}
                />
                <button type="button" className="pill" onClick={playAgain} style={{ marginTop: '0.75rem' }}>
                  다음 경기
                </button>
              </>
            )}
          </>
        )}
      </section>
    </div>
  )
}

function clamp(v: number) {
  return Math.max(0, Math.min(100, v))
}

export default App
