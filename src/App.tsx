import { useEffect, useId, useState } from 'react'
import gameData from './data/players.json'
import type { AnswerTone, GameData, InterviewStyle, MatchOutcome, Player } from './types'
import PitchBoard from './PitchBoard'
import MatchSimulator, { MatchReport } from './MatchSimulator'
import PressConference from './PressConference'
import ManagerIcon from './ManagerIcon'
import { computeRating, type MatchEvent } from './matchEngine'
import { AVAILABLE_FORMATIONS } from './formations'
import './App.css'

const data = gameData as GameData

function pickRandomOpponentId(excludeTeamId: string) {
  const candidates = data.teams.filter((t) => t.id !== excludeTeamId)
  return candidates[Math.floor(Math.random() * candidates.length)].id
}

const STEP_LABELS = ['대표팀', '감독 유형', '전술 보드', '경기']

const INTERVIEW_STYLE_LABELS: Record<InterviewStyle, string> = {
  limited: '제한적',
  standard: '보통',
  friendly: '자유로운',
}

const TONE_LABELS: Record<AnswerTone, string> = {
  defensive: '방어적',
  honest: '솔직',
  provocative: '도발적',
  humorous: '유머',
}

function Logo({ size = 28 }: { size?: number }) {
  const gradientId = useId()
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={gradientId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#5aa4fd" />
          <stop offset="1" stopColor="#1b64da" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="16" fill={`url(#${gradientId})`} />
      <circle cx="32" cy="32" r="21" fill="#ffffff" />
      <g stroke="#12213f" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <polygon points="32,25 38.66,29.84 36.12,37.66 27.88,37.66 25.34,29.84" fill="#12213f" />
        <line x1="32" y1="25" x2="32" y2="15.5" />
        <line x1="38.66" y1="29.84" x2="47.2" y2="27.06" />
        <line x1="36.12" y1="37.66" x2="41.4" y2="44.94" />
        <line x1="27.88" y1="37.66" x2="22.6" y2="44.94" />
        <line x1="25.34" y1="29.84" x2="16.8" y2="27.06" />
        <circle cx="32" cy="15.5" r="1.6" fill="#12213f" stroke="none" />
        <circle cx="47.2" cy="27.06" r="1.6" fill="#12213f" stroke="none" />
        <circle cx="41.4" cy="44.94" r="1.6" fill="#12213f" stroke="none" />
        <circle cx="22.6" cy="44.94" r="1.6" fill="#12213f" stroke="none" />
        <circle cx="16.8" cy="27.06" r="1.6" fill="#12213f" stroke="none" />
      </g>
    </svg>
  )
}

function SectionHeading({ eyebrow, title }: { eyebrow: string; title: string }) {
  return (
    <div className="section-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
    </div>
  )
}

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

function PlayerCard({ player, badge }: { player: Player; badge: '선발' | '후보' }) {
  return (
    <div className="player-card">
      <div className="player-card-header">
        <span className="player-position">{player.position}</span>
        <span className={`player-badge ${badge === '선발' ? 'starter' : 'bench'}`}>{badge}</span>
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

const RULES = [
  {
    title: '대표팀과 감독 유형을 고르세요',
    desc: '감독 유형에 따라 인터뷰 스타일과 경기 중 능력치 보너스/페널티가 달라집니다.',
  },
  {
    title: '포메이션을 배치하세요',
    desc: '드래그앤드롭으로 선수를 필드와 벤치 사이에서 자유롭게 옮기고, 5가지 포메이션 중 골라보세요.',
  },
  {
    title: '경기를 지휘하세요',
    desc: '90분이 압축 재생되는 동안 최대 3번까지 선수 교체를 할 수 있고, 교체 시점 이후 결과가 실제로 바뀝니다.',
  },
  {
    title: '기자회견에 답하세요',
    desc: '답변 톤에 따라 팬 지지율 · 미디어 친밀도 · 선수단 사기가 바뀌고, 팬 지지율이 10 이하로 떨어지면 경질됩니다.',
  },
]

function App() {
  const [started, setStarted] = useState(false)
  const [step, setStep] = useState(1)
  const [selectedTeamId, setSelectedTeamId] = useState(data.teams[0].id)
  const [selectedManagerId, setSelectedManagerId] = useState(data.managers[0].id)
  const [lineup, setLineup] = useState<(Player | null)[]>([])
  const [bench, setBench] = useState<Player[]>([])
  const [selectedFormation, setSelectedFormation] = useState(data.teams[0].formation)

  const [managerStats, setManagerStats] = useState({ fanSupport: 50, mediaRelation: 50, squadMorale: 50 })
  const [matchOutcome, setMatchOutcome] = useState<MatchOutcome | null>(null)
  const [matchKey, setMatchKey] = useState(0)
  const [fired, setFired] = useState(false)
  const [matchHistory, setMatchHistory] = useState<
    { opponent: string; homeGoals: number; awayGoals: number; outcome: MatchOutcome; log: MatchEvent[] }[]
  >([])
  const [expandedHistoryIndex, setExpandedHistoryIndex] = useState<number | null>(null)

  const team = data.teams.find((t) => t.id === selectedTeamId)!
  const manager = data.managers.find((m) => m.id === selectedManagerId)!

  const [photoIndex, setPhotoIndex] = useState(0)
  const [opponentId, setOpponentId] = useState(() => pickRandomOpponentId(data.teams[0].id))

  useEffect(() => {
    setLineup(team.players.slice(0, 11))
    setBench(team.players.slice(11))
    setSelectedFormation(team.formation)
    setOpponentId(pickRandomOpponentId(selectedTeamId))
  }, [selectedTeamId])

  useEffect(() => {
    if (step === 1) {
      setPhotoIndex(Math.floor(Math.random() * team.trivia.photos.length))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, selectedTeamId])

  const trivPhoto = team.trivia.photos[photoIndex] ?? team.trivia.photos[0]

  const filledLineup = lineup.filter((p): p is Player => p !== null)

  const opponent = data.teams.find((t) => t.id === opponentId) ?? data.teams[0]

  const isPreferredFormation = selectedFormation === team.formation
  const formationModifier =
    manager.id === 'stubborn'
      ? isPreferredFormation
        ? manager.effects.preferredFormationBonus ?? 0
        : -(manager.effects.otherFormationPenalty ?? 0)
      : 0
  const varianceRange = manager.id === 'improviser' ? manager.effects.lineupVariance ?? 0 : 0

  const opponentRating = computeRating(opponent.players.slice(0, 11))

  function handleMatchEnd(outcome: MatchOutcome, homeGoals: number, awayGoals: number, log: MatchEvent[]) {
    setMatchOutcome(outcome)
    setMatchHistory((prev) => [...prev, { opponent: opponent.name, homeGoals, awayGoals, outcome, log }])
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
    setOpponentId(pickRandomOpponentId(selectedTeamId))
  }

  function beginGame() {
    setStarted(true)
    setStep(1)
  }

  return (
    <div className="app">
      {!started ? (
        <>
          <header className="hero">
            <div className="hero-logo">
              <Logo size={48} />
            </div>
            <p className="hero-eyebrow">🏆 2026 FIFA 월드컵 · 데이커 해커톤</p>
            <h1 className="game-title">
              THIS IS <span className="highlight">FOOTBALL</span>
            </h1>
            <p className="hero-tagline">나만의 전술로 승부하는 축구 감독 시뮬레이터</p>
            <p className="hero-sub">
              월드컵 데이터로 전술을 짜고, 경기를 지휘하고, 기자회견까지 — 감독의 90분을 직접 플레이하세요.
            </p>
            <div className="hero-stats">
              <div className="hero-stat">
                <strong>{data.teams.length}</strong>
                <span>참가국</span>
              </div>
              <div className="hero-stat">
                <strong>{data.managers.length}</strong>
                <span>감독 유형</span>
              </div>
              <div className="hero-stat">
                <strong>{AVAILABLE_FORMATIONS.length}</strong>
                <span>포메이션</span>
              </div>
              <div className="hero-stat">
                <strong>3</strong>
                <span>교체 기회</span>
              </div>
            </div>
          </header>

          <section className="rules-card">
            <SectionHeading eyebrow="HOW TO PLAY" title="게임 진행 방식" />
            <ol className="rules-list">
              {RULES.map((rule, i) => (
                <li key={rule.title} className="rule-item">
                  <span className="rule-number">{i + 1}</span>
                  <div>
                    <div className="rule-title">{rule.title}</div>
                    <p className="rule-desc">{rule.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
            <button type="button" className="pill active rules-start" onClick={beginGame}>
              시작하기
            </button>
          </section>
        </>
      ) : (
        <header className="app-topbar">
          <button type="button" className="topbar-logo" onClick={() => setStarted(false)}>
            <Logo size={26} />
            <span>THIS IS FOOTBALL</span>
          </button>
        </header>
      )}

      {started && (
        <>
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

          <nav className="step-nav">
            {STEP_LABELS.map((label, i) => {
              const n = i + 1
              return (
                <button
                  key={label}
                  type="button"
                  className={`step-dot ${step === n ? 'active' : ''} ${step > n ? 'done' : ''}`}
                  onClick={() => setStep(n)}
                >
                  <span className="step-dot-num">{n}</span>
                  <span className="step-dot-label">{label}</span>
                </button>
              )
            })}
          </nav>

          {step === 1 && (
            <section className="team-select">
              <SectionHeading eyebrow="STEP 1" title="대표팀 선택" />
              <div className="pill-row">
                {data.teams.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    className={`pill ${t.id === selectedTeamId ? 'active' : ''}`}
                    onClick={() => setSelectedTeamId(t.id)}
                  >
                    <span className="pill-flag">{t.trivia.flag}</span> {t.name} ({t.formation})
                  </button>
                ))}
              </div>

              <div className="trivia-card">
                <div className="trivia-photo-wrap">
                  <img
                    key={trivPhoto.url}
                    src={trivPhoto.url}
                    alt={trivPhoto.caption}
                    className="trivia-photo"
                    style={{ objectPosition: trivPhoto.focus ?? 'center' }}
                    loading="lazy"
                  />
                  <span className="trivia-photo-caption">
                    {team.trivia.flag} {trivPhoto.caption}
                  </span>
                </div>
                <div className="trivia-body">
                  <div className="trivia-row">
                    <span className="trivia-label">🍽️ 대표 음식</span>
                    <span className="trivia-value">{team.trivia.food.join(' · ')}</span>
                  </div>
                  <div className="trivia-row">
                    <span className="trivia-label">📍 가볼 만한 곳</span>
                    <span className="trivia-value">{team.trivia.attractions.join(' · ')}</span>
                  </div>
                  <div className="trivia-row">
                    <span className="trivia-label">💡 TMI</span>
                    <span className="trivia-value">{team.trivia.tmi}</span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="manager-select">
              <SectionHeading eyebrow="STEP 2" title="감독 유형 선택" />
              <div className="manager-grid">
                {data.managers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`manager-card ${m.id === selectedManagerId ? 'active' : ''}`}
                    onClick={() => setSelectedManagerId(m.id)}
                  >
                    <span className="icon-badge">
                      <ManagerIcon id={m.id} size={24} />
                    </span>
                    <div className="manager-name">{m.name}</div>
                    <div className="manager-desc">{m.description}</div>
                  </button>
                ))}
              </div>
              <div className="interview-style-card">
                <div className="interview-style-head">
                  <span className="interview-style-icon">🎙️</span>
                  <div>
                    <p className="interview-style-title">
                      인터뷰 스타일 · <span className="interview-style-name">{INTERVIEW_STYLE_LABELS[manager.interviewStyle]}</span>
                    </p>
                    <p className="interview-style-desc">기자회견에서 이 감독이 고를 수 있는 답변 톤이에요.</p>
                  </div>
                </div>
                <div className="interview-tone-row">
                  {data.interviewStyleOptions[manager.interviewStyle].map((tone) => (
                    <span key={tone} className="tone-chip">
                      {TONE_LABELS[tone]}
                    </span>
                  ))}
                </div>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="squad">
              <SectionHeading eyebrow="STEP 3" title={`${team.name} 전술 보드`} />
              <div className="squad-layout">
                <div className="squad-board">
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
                </div>

                <div className="squad-stats">
                  <h2 className="sub-heading">선발 라인업 ({filledLineup.length})</h2>
                  <div className="player-grid">
                    {filledLineup.map((p) => (
                      <PlayerCard key={p.id} player={p} badge="선발" />
                    ))}
                  </div>

                  <h2 className="sub-heading">후보 ({bench.length})</h2>
                  <div className="player-grid">
                    {bench.map((p) => (
                      <PlayerCard key={p.id} player={p} badge="후보" />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {step === 4 && (
            <section className="match-section">
              <SectionHeading eyebrow="STEP 4" title={`경기 시뮬레이션 vs ${opponent.name}`} />
              <div className="match-section-inner">
              {matchHistory.length > 0 && (
                <div className="match-history">
                  <h3>지난 경기 기록</h3>
                  <div className="match-history-list">
                    {matchHistory
                      .slice()
                      .reverse()
                      .map((m, revIdx) => {
                        const originalIdx = matchHistory.length - 1 - revIdx
                        const isExpanded = expandedHistoryIndex === originalIdx
                        return (
                          <div key={originalIdx} className="match-history-entry">
                            <button
                              type="button"
                              className={`match-history-item ${m.outcome} ${isExpanded ? 'expanded' : ''}`}
                              onClick={() => setExpandedHistoryIndex(isExpanded ? null : originalIdx)}
                            >
                              <span className="mh-result">
                                {m.outcome === 'win' ? '승' : m.outcome === 'loss' ? '패' : '무'}
                              </span>
                              <span className="mh-score">
                                {m.homeGoals} : {m.awayGoals}
                              </span>
                              <span className="mh-opponent">vs {m.opponent}</span>
                              <span className="mh-chevron">{isExpanded ? '▲' : '▼'}</span>
                            </button>
                            {isExpanded && (
                              <MatchReport
                                log={m.log}
                                homeGoals={m.homeGoals}
                                awayGoals={m.awayGoals}
                                awayTeamName={m.opponent}
                              />
                            )}
                          </div>
                        )
                      })}
                  </div>
                </div>
              )}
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
                    homeFormation={selectedFormation}
                    awayTeamName={opponent.name}
                    awayLineup={opponent.players.slice(0, 11)}
                    awayFormation={opponent.formation}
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
              </div>
            </section>
          )}
        </>
      )}
    </div>
  )
}

function clamp(v: number) {
  return Math.max(0, Math.min(100, v))
}

export default App
