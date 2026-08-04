import { useEffect, useMemo, useState } from 'react'
import gameData from './data/players.json'
import type { AnswerTone, GameData, InterviewStyle, MatchOutcome, Player, Team } from './types'
import PitchBoard, { type LineupSlot } from './PitchBoard'
import MatchSimulator, { MatchReport } from './MatchSimulator'
import PressConference from './PressConference'
import ManagerIcon from './ManagerIcon'
import TournamentPanel from './TournamentPanel'
import {
  computePlayerRatings,
  computeRating,
  computeShapeDelta,
  computeTournamentOdds,
  computeWidthDelta,
  ratingTier,
  shapeDeltaToAvgY,
  widthDeltaToAvgSpread,
  SHAPE_DELTA_RANGE,
  WIDTH_DELTA_RANGE,
  type MatchEvent,
  type MatchStats,
  type PressLevel,
  type TacticStyle,
} from './matchEngine'
import {
  createTournament,
  getTournamentStage,
  getUserGroupStanding,
  recordUserGroupResult,
  recordUserKnockoutResult,
  type FixtureResult,
  type PenaltyScore,
  type TournamentState,
} from './tournament'
import { AVAILABLE_FORMATIONS, FORMATION_COORDS } from './formations'
import './App.css'

const ASSET_BASE = import.meta.env.BASE_URL

const data = gameData as GameData

// computeTournamentOdds runs a fresh random Monte Carlo sample each call; cache by
// team id so revisiting the same team's card shows a stable number instead of
// jittering a few points on every open (the underlying squad stats never change).
const tournamentOddsCache = new Map<string, ReturnType<typeof computeTournamentOdds>>()
function getTournamentOdds(teams: Team[], teamId: string) {
  const cached = tournamentOddsCache.get(teamId)
  if (cached) return cached
  const odds = computeTournamentOdds(teams, teamId)
  tournamentOddsCache.set(teamId, odds)
  return odds
}

const STEP_LABELS = ['대표팀', '감독 유형', '전술 보드', '경기']

const FAMOUS_MANAGERS = [
  {
    flag: '🇪🇸',
    name: '펩 과르디올라',
    born: '1971년생 · 스페인',
    playerCareer: '바르셀로나 미드필더로 활약, 스페인 대표팀 47경기 출전',
    managerCareer: '바르셀로나 → 바이에른 뮌헨 → 맨체스터 시티',
    tag: '점유율 축구의 완성자',
    desc: '바르셀로나·바이에른·맨시티에서 티키타카로 리그를 지배했다.',
    photo:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/6/60/Josep_Guardiola_2023-10-04_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League%2C_RB_Leipzig_-_Manchester_City_FC_1DX_2797_%28cropped%29.jpg/500px-Josep_Guardiola_2023-10-04_Fu%C3%9Fball%2C_M%C3%A4nner%2C_UEFA_Champions_League%2C_RB_Leipzig_-_Manchester_City_FC_1DX_2797_%28cropped%29.jpg',
  },
  {
    flag: '🇩🇪',
    name: '위르겐 클롭',
    born: '1967년생 · 독일',
    playerCareer: '마인츠 05에서 공격수·수비수로 활약 (분데스리가 승격 주역)',
    managerCareer: '마인츠 05 → 보루시아 도르트문트 → 리버풀',
    tag: '게겐프레싱의 창시자',
    desc: '도르트문트와 리버풀을 전방 압박 축구로 챔피언스리그 정상에 세웠다.',
    photo:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/8/81/J%C3%BCrgen_Klopp%2C_Liverpool_vs._Chelsea%2C_UEFA_Super_Cup_2019-08-14_04.jpg/500px-J%C3%BCrgen_Klopp%2C_Liverpool_vs._Chelsea%2C_UEFA_Super_Cup_2019-08-14_04.jpg',
  },
  {
    flag: '🇮🇹',
    name: '카를로 안첼로티',
    born: '1959년생 · 이탈리아',
    playerCareer: 'AC 밀란·로마 미드필더, 이탈리아 대표팀으로 1990 월드컵 출전',
    managerCareer: 'AC 밀란 → 첼시 → PSG → 레알 마드리드 → 나폴리 → 브라질 대표팀',
    tag: '유러피언컵 최다 우승',
    desc: '5개 빅리그 우승컵을 모두 들어올린 유일한 감독.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Carlo_Ancelotti_Brazil_V_Morocco_13_June_2026-34.jpg/500px-Carlo_Ancelotti_Brazil_V_Morocco_13_June_2026-34.jpg',
  },
  {
    flag: '🇵🇹',
    name: '조제 무리뉴',
    born: '1963년생 · 포르투갈',
    playerCareer: '4부리그 수준에서 짧게 활동, 이후 통역·코치로 지도자 입문',
    managerCareer: 'FC 포르투 → 첼시 → 인터 밀란 → 레알 마드리드 → 맨유',
    tag: '실리 축구의 대가',
    desc: '"스페셜 원" — 거쳐간 클럽마다 트로피 사냥꾼으로 불렸다.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/thumb/e/e1/Jos%C3%A9_Mourinho_20250206_%281%29.jpg/500px-Jos%C3%A9_Mourinho_20250206_%281%29.jpg',
  },
  {
    flag: '🏴',
    name: '알렉스 퍼거슨',
    born: '1941년생 · 스코틀랜드',
    playerCareer: '스코틀랜드 리그 공격수, 던펌린·레인저스 등에서 활약',
    managerCareer: '애버딘 → 맨체스터 유나이티드 (26년)',
    tag: '맨유 왕조의 설계자',
    desc: '맨체스터 유나이티드를 이끌며 38개의 트로피를 들어올렸다.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/0/03/Alex_Ferguson_2012.jpg',
  },
  {
    flag: '🇦🇷',
    name: '리오넬 스칼로니',
    born: '1978년생 · 아르헨티나',
    playerCareer: '뉴웰스·데포르티보·웨스트햄·아틀레티코 등 수비수로 활약',
    managerCareer: '아르헨티나 대표팀 코치 → 아르헨티나 감독 (2018~)',
    tag: '2022 월드컵 우승',
    desc: '아르헨티나를 36년 만에 다시 월드컵 정상에 올려놓았다.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/7/7c/Lionel_Scaloni_-_2022.jpg',
  },
  {
    flag: '🇫🇷',
    name: '지네딘 지단',
    born: '1972년생 · 프랑스',
    playerCareer: '유벤투스·레알 마드리드 미드필더, 1998 월드컵·2000 유로 우승, 발롱도르 수상',
    managerCareer: '레알 마드리드 B팀 → 레알 마드리드 1군 감독',
    tag: '챔피언스리그 3연패',
    desc: '레알 마드리드 감독으로 2016~2018년 챔피언스리그 3연패를 달성했다.',
    photo: 'https://upload.wikimedia.org/wikipedia/commons/f/f3/Zinedine_Zidane_by_Tasnim_03.jpg',
  },
  {
    flag: '🇫🇷',
    name: '아르센 벵거',
    born: '1949년생 · 프랑스',
    playerCareer: '스트라스부르 등에서 수비수로 활동, 선수로는 두각을 드러내지 못함',
    managerCareer: '낭시 → 모나코 → 나고야 그램퍼스 → 아스널 (22년)',
    tag: '무패 우승 "인빈시블스"',
    desc: '아스널을 이끌며 2003-04 시즌 프리미어리그 무패 우승을 만들어냈다.',
    photo:
      'https://upload.wikimedia.org/wikipedia/commons/thumb/8/87/25th_Laureus_World_Sports_Awards_-_Red_Carpet_-_Ars%C3%A8ne_Wenger_-_240422_192850_%28cropped%29.jpg/500px-25th_Laureus_World_Sports_Awards_-_Red_Carpet_-_Ars%C3%A8ne_Wenger_-_240422_192850_%28cropped%29.jpg',
  },
]

const ROUND_LABELS = { ro8: '8강', sf: '4강', final: '결승' } as const
const PRESS_DECLINE_EFFECT = { fanSupport: -3, mediaRelation: -6, squadMorale: 2 }

const CUSTOM_TACTICS_STORAGE_KEY = 'tif-custom-tactics'

interface CustomTactic {
  id: string
  name: string
  positions: { x: number; y: number }[]
  press: PressLevel
  style: TacticStyle
}

function computeTacticPositions(formation: string, lineHeight: number, width: number) {
  const coords = FORMATION_COORDS[formation] ?? FORMATION_COORDS['4-3-3']
  const outfield = coords.filter((c) => c.position !== 'GK')
  const baseAvgY = outfield.reduce((s, c) => s + c.y, 0) / outfield.length
  const targetAvgY = shapeDeltaToAvgY(lineHeight)
  const yOffset = targetAvgY - baseAvgY

  const baseAvgSpread = outfield.reduce((s, c) => s + Math.abs(c.x - 50), 0) / outfield.length
  const targetAvgSpread = Math.max(4, widthDeltaToAvgSpread(width))
  const scale = baseAvgSpread > 0 ? targetAvgSpread / baseAvgSpread : 1

  return coords.map((c) => {
    if (c.position === 'GK') return { x: c.x, y: c.y }
    return { x: clampPct(50 + (c.x - 50) * scale), y: clampPct(c.y + yOffset) }
  })
}

function clampPct(v: number) {
  return Math.max(4, Math.min(96, v))
}

function loadCustomTactics(): CustomTactic[] {
  try {
    const raw = localStorage.getItem(CUSTOM_TACTICS_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter(
      (t): t is CustomTactic => !!t && typeof t === 'object' && Array.isArray((t as CustomTactic).positions),
    )
  } catch {
    return []
  }
}

function saveCustomTactics(tactics: CustomTactic[]) {
  try {
    localStorage.setItem(CUSTOM_TACTICS_STORAGE_KEY, JSON.stringify(tactics))
  } catch {
    // ignore storage failures (e.g. private browsing)
  }
}

const TACTIC_STYLE_OPTIONS: { id: TacticStyle; label: string; desc: string }[] = [
  { id: 'possession', label: '점유율 축구', desc: '안정적으로 경기를 지배 — 강팀일수록 효과적' },
  { id: 'balanced', label: '밸런스', desc: '변화 없는 기본 전술' },
  { id: 'counter', label: '역습 축구', desc: '강한 상대에게 이변을 노림 — 이미 우세하면 손해' },
]

const PRESS_LEVEL_OPTIONS: { id: PressLevel; label: string; desc: string }[] = [
  { id: 'low', label: '낮음 (내려앉기)', desc: '수비적으로 안전하게 — 카드 위험은 낮지만 상대 전개를 못 끊음' },
  { id: 'medium', label: '보통', desc: '기본 압박 강도' },
  { id: 'high', label: '높음 (전방 압박)', desc: '상대 빌드업을 강하게 방해 — 뒷공간 노출 + 카드 위험 상승' },
]

// Illustrative-only pitch nudge (% of pitch height) so picking a style/press visibly
// previews whether the team plays higher up the pitch or sits deeper — purely cosmetic,
// the real attack/defense math lives in matchEngine's styleDelta/pressDelta.
const TACTIC_STYLE_VISUAL_SHIFT: Record<TacticStyle, number> = { possession: -3, balanced: 0, counter: 2.5 }
const PRESS_VISUAL_SHIFT: Record<PressLevel, number> = { low: 3, medium: 0, high: -3 }
function tacticVisualShiftY(style: TacticStyle, press: PressLevel): number {
  return Math.max(-6, Math.min(6, TACTIC_STYLE_VISUAL_SHIFT[style] + PRESS_VISUAL_SHIFT[press]))
}

function buildLineup(players: Player[], formation: string): LineupSlot[] {
  const coords = FORMATION_COORDS[formation] ?? FORMATION_COORDS['4-3-3']
  return players.slice(0, 11).map((p, i) => ({ player: p, x: coords[i]?.x ?? 50, y: coords[i]?.y ?? 50 }))
}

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

function Logo({ size = 28, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <img
      src={inverted ? `${ASSET_BASE}logo-icon-inverted.png` : `${ASSET_BASE}logo-icon.png`}
      alt="THIS IS FOOTBALL"
      width={size}
      height={size}
      style={{ borderRadius: '50%' }}
    />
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

// Pin positions as % of the world-map.svg (800x400 equirectangular) image.
// Computed from each capital's lat/long, with the crowded Western-European
// cluster manually nudged apart so the pins don't overlap at map scale.
const TEAM_MAP_COORDS: Record<string, { x: number; y: number }> = {
  kor: { x: 85.3, y: 29.1 },
  jpn: { x: 89.5, y: 30.5 },
  bra: { x: 36.7, y: 58.8 },
  arg: { x: 32.5, y: 70.0 },
  uru: { x: 37.0, y: 71.0 },
  mar: { x: 47.0, y: 32.5 },
  usa: { x: 27.0, y: 27.0 },
  eng: { x: 48.5, y: 19.0 },
  ned: { x: 51.8, y: 18.0 },
  bel: { x: 50.5, y: 23.0 },
  fra: { x: 48.5, y: 25.5 },
  ger: { x: 55.0, y: 18.5 },
  ita: { x: 55.5, y: 29.5 },
  cro: { x: 58.5, y: 26.0 },
  esp: { x: 44.5, y: 29.5 },
  por: { x: 41.0, y: 29.5 },
}

function WorldMapPicker({
  teams,
  selectedTeamId,
  locked,
  onSelect,
}: {
  teams: Team[]
  selectedTeamId: string
  locked: boolean
  onSelect: (id: string) => void
}) {
  return (
    <div className="world-map-scroll">
      <div className="world-map-wrap">
        <img src={`${ASSET_BASE}world-map.svg`} alt="세계지도" className="world-map-img" draggable={false} />
        {teams.map((t) => {
          const coord = TEAM_MAP_COORDS[t.id]
          if (!coord) return null
          return (
            <button
              key={t.id}
              type="button"
              className={`world-map-pin ${t.id === selectedTeamId ? 'active' : ''}`}
              style={{ left: `${coord.x}%`, top: `${coord.y}%` }}
              disabled={locked && t.id !== selectedTeamId}
              onClick={() => onSelect(t.id)}
              title={t.name}
            >
              <span className="world-map-pin-flag">{t.trivia.flag}</span>
              <span className="world-map-pin-label">{t.name}</span>
            </button>
          )
        })}
      </div>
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

function PlayerCard({
  player,
  badge,
  selected,
  onSelect,
}: {
  player: Player
  badge: '선발' | '후보'
  selected?: boolean
  onSelect?: () => void
}) {
  const overall = Math.round(
    (player.stats.pace + player.stats.shooting + player.stats.passing + player.stats.stamina + player.stats.defense) /
      5,
  )
  return (
    <div className={`player-card ${selected ? 'selected' : ''}`} onClick={onSelect}>
      <div className="player-card-header">
        <span className="player-position">{player.position}</span>
        <span className={`player-badge ${badge === '선발' ? 'starter' : 'bench'}`}>{badge}</span>
        <span className="player-number">#{player.number}</span>
      </div>
      <div className="player-name">{player.name}</div>
      <div className="player-overall">종합 {overall}</div>
      <StatBar label="속도" value={player.stats.pace} />
      <StatBar label="슈팅" value={player.stats.shooting} />
      <StatBar label="패스" value={player.stats.passing} />
      <StatBar label="체력" value={player.stats.stamina} />
      <StatBar label="수비" value={player.stats.defense} />
    </div>
  )
}

function SquadRatingSummary({ lineup }: { lineup: Player[] }) {
  if (lineup.length === 0) return null
  const rating = computeRating(lineup)
  const attack = Math.round(clamp(rating.attack))
  const defense = Math.round(clamp(rating.defense))
  return (
    <div className="squad-rating-summary">
      <div className="squad-rating-row">
        <span className="squad-rating-label">⚔️ 공격력</span>
        <div className="stat-track">
          <div className="stat-fill attack" style={{ width: `${attack}%` }} />
        </div>
        <span className="squad-rating-value">{attack}</span>
      </div>
      <div className="squad-rating-row">
        <span className="squad-rating-label">🛡️ 수비력</span>
        <div className="stat-track">
          <div className="stat-fill defense" style={{ width: `${defense}%` }} />
        </div>
        <span className="squad-rating-value">{defense}</span>
      </div>
    </div>
  )
}

const PREVIEWS = [
  { src: `${ASSET_BASE}previews/world-map.png`, title: '세계 지도에서 대표팀 선택', desc: '지도 위 국기를 눌러 원하는 대표팀을 고르세요.' },
  { src: `${ASSET_BASE}previews/tactics-pitch.png`, title: '드래그 앤 드롭 전술 보드', desc: '선수를 자유롭게 배치하고 나만의 전술을 저장하세요.' },
  { src: `${ASSET_BASE}previews/live-match.png`, title: '실시간 경기 진행', desc: '90분이 압축 재생되며 득점·경고가 실시간으로 펼쳐집니다.' },
  { src: `${ASSET_BASE}previews/tournament-panel.png`, title: '조별리그 · 득점왕 기록', desc: '순위표와 득점왕·도움왕 랭킹을 한눈에 확인하세요.' },
]

const RULES = [
  {
    icon: '🧢',
    title: '대표팀과 감독 유형을 고르세요',
    desc: '감독 유형에 따라 인터뷰 스타일과 경기 중 능력치 보너스/페널티가 달라집니다.',
  },
  {
    icon: '🧩',
    title: '포메이션을 배치하세요',
    desc: '드래그앤드롭으로 선수를 필드와 벤치 사이에서 자유롭게 옮기고, 5가지 포메이션 중 골라보세요.',
  },
  {
    icon: '🎮',
    title: '경기를 지휘하세요',
    desc: '90분이 압축 재생되는 동안 최대 3번까지 선수 교체를 할 수 있고, 교체 시점 이후 결과가 실제로 바뀝니다.',
  },
  {
    icon: '🎙️',
    title: '기자회견에 답하세요',
    desc: '답변 톤에 따라 팬 지지율 · 미디어 친밀도 · 선수단 사기가 바뀌고, 팬 지지율이 10 이하로 떨어지면 경질됩니다.',
  },
]

function App() {
  const [started, setStarted] = useState(false)
  const [step, setStep] = useState(1)
  const [maxStepReached, setMaxStepReached] = useState(1)
  const [selectedTeamId, setSelectedTeamId] = useState(data.teams[0].id)
  const [selectedManagerId, setSelectedManagerId] = useState(data.managers[0].id)
  const teamLocked = maxStepReached > 1
  const managerLocked = maxStepReached > 2
  const [teamInfoModalOpen, setTeamInfoModalOpen] = useState(false)
  const [topbarMenuOpen, setTopbarMenuOpen] = useState(false)
  const [lineup, setLineup] = useState<LineupSlot[]>(() => buildLineup(data.teams[0].players, data.teams[0].formation))
  const [bench, setBench] = useState<Player[]>(data.teams[0].players.slice(11))
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null)
  const [selectedFormation, setSelectedFormation] = useState(data.teams[0].formation)
  const [tacticStyle, setTacticStyle] = useState<TacticStyle>('balanced')
  const [pressLevel, setPressLevel] = useState<PressLevel>('medium')
  const [customTactics, setCustomTactics] = useState<CustomTactic[]>(() => loadCustomTactics())
  const [tacticModalOpen, setTacticModalOpen] = useState(false)
  const [editingTacticId, setEditingTacticId] = useState<string | null>(null)
  const [tacticEditMode, setTacticEditMode] = useState(false)
  const [famousManagerIndex, setFamousManagerIndex] = useState<number | null>(null)
  const [draftTactic, setDraftTactic] = useState<{
    name: string
    formation: string
    lineHeight: number
    width: number
    press: PressLevel
    style: TacticStyle
    positions: LineupSlot[]
  } | null>(null)

  const [managerStats, setManagerStats] = useState({ fanSupport: 50, mediaRelation: 50, squadMorale: 50 })
  const [matchOutcome, setMatchOutcome] = useState<MatchOutcome | null>(null)
  const [matchSummary, setMatchSummary] = useState<{
    log: MatchEvent[]
    homeLineup: Player[]
    stats: MatchStats
  } | null>(null)
  const [postMatchStage, setPostMatchStage] = useState<'summary' | 'press' | 'declined'>('summary')
  const [pressInterviewDone, setPressInterviewDone] = useState(false)
  const [pressAnswering, setPressAnswering] = useState(false)
  const [matchKey, setMatchKey] = useState(0)
  const [fired, setFired] = useState(false)
  const [matchHistory, setMatchHistory] = useState<
    { opponent: string; homeGoals: number; awayGoals: number; outcome: MatchOutcome; log: MatchEvent[] }[]
  >([])
  const [expandedHistoryIndex, setExpandedHistoryIndex] = useState<number | null>(null)
  const [groupDrawRevealed, setGroupDrawRevealed] = useState(false)

  const [tournament, setTournament] = useState<TournamentState | null>(null)
  const [opponentId, setOpponentId] = useState<string | null>(null)
  const [currentRound, setCurrentRound] = useState<'group' | 'ro8' | 'sf' | 'final'>('group')

  const team = data.teams.find((t) => t.id === selectedTeamId)!
  const manager = data.managers.find((m) => m.id === selectedManagerId)!

  const [photoIndex, setPhotoIndex] = useState(0)

  useEffect(() => {
    setMaxStepReached((m) => Math.max(m, step))
  }, [step])

  useEffect(() => {
    setLineup(buildLineup(team.players, team.formation))
    setBench(team.players.slice(11))
    setSelectedFormation(team.formation)
  }, [selectedTeamId])

  useEffect(() => {
    if (managerLocked && !tournament && data.teams.length >= 16) {
      const t = createTournament(selectedTeamId, data.teams)
      setTournament(t)
      const stage = getTournamentStage(t)
      if (stage.kind === 'group' || stage.kind === 'knockout') {
        setOpponentId(stage.opponentId)
        setCurrentRound(stage.kind === 'group' ? 'group' : stage.round)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [managerLocked, tournament])

  useEffect(() => {
    if (step === 1) {
      setPhotoIndex(Math.floor(Math.random() * team.trivia.photos.length))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, selectedTeamId])

  const trivPhoto = team.trivia.photos[photoIndex] ?? team.trivia.photos[0]
  const tournamentOdds = useMemo(() => getTournamentOdds(data.teams, selectedTeamId), [selectedTeamId])

  const filledLineup = lineup.map((s) => s.player)
  const outfieldSlots = lineup.filter((s) => s.player.position !== 'GK')
  const shapeDelta = computeShapeDelta(outfieldSlots.map((s) => s.y))
  const widthDelta = computeWidthDelta(outfieldSlots.map((s) => s.x))
  const tacticShiftValue = tacticVisualShiftY(tacticStyle, pressLevel)

  const opponent = data.teams.find((t) => t.id === opponentId) ?? data.teams.find((t) => t.id !== selectedTeamId)!

  const stage = tournament ? getTournamentStage(tournament) : null

  const isPreferredFormation = selectedFormation === team.formation
  const formationModifier =
    manager.id === 'stubborn'
      ? isPreferredFormation
        ? manager.effects.preferredFormationBonus ?? 0
        : -(manager.effects.otherFormationPenalty ?? 0)
      : 0
  const varianceRange = manager.id === 'improviser' ? manager.effects.lineupVariance ?? 0 : 0

  const opponentRating = computeRating(opponent.players.slice(0, 11))
  const homeRating = computeRating(filledLineup)
  const groupKnown = matchHistory.length > 0 || groupDrawRevealed

  function handleMatchEnd(
    outcome: MatchOutcome,
    homeGoals: number,
    awayGoals: number,
    log: MatchEvent[],
    finalHomeLineup: Player[],
    stats: MatchStats,
    penalties?: PenaltyScore,
  ) {
    setMatchOutcome(outcome)
    setMatchSummary({ log, homeLineup: finalHomeLineup, stats })
    setPostMatchStage('summary')
    setPressInterviewDone(false)
    setMatchHistory((prev) => [...prev, { opponent: opponent.name, homeGoals, awayGoals, outcome, log }])
    if (!tournament || !stage || !opponentId) return
    if (stage.kind === 'group') {
      setTournament(recordUserGroupResult(tournament, data.teams, opponentId, homeGoals, awayGoals, log))
    } else if (stage.kind === 'knockout') {
      const match = tournament[stage.round].find((m) => m.homeId === selectedTeamId || m.awayId === selectedTeamId)!
      const result: FixtureResult =
        match.homeId === selectedTeamId
          ? { homeId: selectedTeamId, awayId: opponentId, homeGoals, awayGoals, penalties }
          : {
              homeId: opponentId,
              awayId: selectedTeamId,
              homeGoals: awayGoals,
              awayGoals: homeGoals,
              penalties: penalties ? { homeGoals: penalties.awayGoals, awayGoals: penalties.homeGoals } : undefined,
            }
      setTournament(recordUserKnockoutResult(tournament, data.teams, stage.round, result, log))
    }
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
    setPressInterviewDone(true)
  }

  function handleDeclinePress() {
    if (!confirm('기자회견을 거부하면 미디어와의 관계가 나빠집니다. 그래도 거부할까요?')) return
    handlePressComplete(PRESS_DECLINE_EFFECT)
    setPostMatchStage('declined')
  }

  function handleNextMatchClick() {
    if (postMatchStage === 'press' && !pressInterviewDone) {
      if (!confirm('아직 기자회견에 답하지 않았습니다. 지금 넘어가면 미디어와의 관계가 나빠집니다. 그래도 다음 경기로 넘어갈까요?')) {
        return
      }
      handlePressComplete(PRESS_DECLINE_EFFECT)
    }
    nextMatch()
  }

  function nextMatch() {
    setMatchOutcome(null)
    setMatchSummary(null)
    setMatchKey((k) => k + 1)
    if (tournament) {
      const next = getTournamentStage(tournament)
      if (next.kind === 'group' || next.kind === 'knockout') {
        setOpponentId(next.opponentId)
        setCurrentRound(next.kind === 'group' ? 'group' : next.round)
      }
    }
  }

  function beginGame() {
    setStarted(true)
    setStep(1)
  }

  function goToStep(n: number) {
    if (n > 1 && !teamLocked) {
      if (!confirm(`${team.name} 대표팀으로 확정할까요? 선택 후에는 변경할 수 없습니다.`)) return
    }
    if (n > 2 && !managerLocked) {
      if (!confirm(`${manager.name} 감독으로 확정할까요? 선택 후에는 변경할 수 없습니다.`)) return
    }
    setStep(n)
  }

  function selectTeamFromMap(id: string) {
    setSelectedTeamId(id)
    setTeamInfoModalOpen(true)
  }

  function confirmTeamAndAdvance() {
    setTeamInfoModalOpen(false)
    setStep(2)
  }

  function applyFormation(f: string) {
    setSelectedFormation(f)
    const coords = FORMATION_COORDS[f] ?? FORMATION_COORDS['4-3-3']
    setLineup((prev) => prev.map((slot, i) => ({ ...slot, x: coords[i]?.x ?? slot.x, y: coords[i]?.y ?? slot.y })))
    // plain formations always use default tactic settings — custom style/press
    // only comes from a saved custom tactic
    setTacticStyle('balanced')
    setPressLevel('medium')
  }

  function openTacticModal() {
    // always start a fresh draft from a neutral formation layout — not the
    // current lineup's shape/width, which could still carry a previous tactic's edits
    const formation = selectedFormation || team.formation
    const coords = computeTacticPositions(formation, 0, 0)
    setEditingTacticId(null)
    setDraftTactic({
      name: '',
      formation,
      lineHeight: 0,
      width: 0,
      press: pressLevel,
      style: tacticStyle,
      positions: lineup.map((slot, i) => ({ player: slot.player, x: coords[i]?.x ?? slot.x, y: coords[i]?.y ?? slot.y })),
    })
    setTacticModalOpen(true)
  }

  function openTacticModalForEdit(tactic: CustomTactic) {
    const formation = selectedFormation || team.formation
    setEditingTacticId(tactic.id)
    setDraftTactic({
      name: tactic.name,
      formation,
      lineHeight: 0,
      width: 0,
      press: tactic.press,
      style: tactic.style,
      positions: lineup.map((slot, i) => ({
        player: slot.player,
        x: tactic.positions[i]?.x ?? slot.x,
        y: tactic.positions[i]?.y ?? slot.y,
      })),
    })
    setTacticModalOpen(true)
  }

  function regenerateDraftPositions(patch: { formation?: string; lineHeight?: number; width?: number }) {
    setDraftTactic((prev) => {
      if (!prev) return prev
      const next = { ...prev, ...patch }
      const coords = computeTacticPositions(next.formation, next.lineHeight, next.width)
      return {
        ...next,
        positions: next.positions.map((slot, i) => ({ ...slot, x: coords[i]?.x ?? slot.x, y: coords[i]?.y ?? slot.y })),
      }
    })
  }

  function confirmDraftTactic() {
    if (!draftTactic) return
    setSelectedFormation(draftTactic.formation)
    setLineup((prev) =>
      prev.map((slot) => {
        const match = draftTactic.positions.find((p) => p.player.id === slot.player.id)
        return match ? { ...slot, x: match.x, y: match.y } : slot
      }),
    )
    setTacticStyle(draftTactic.style)
    setPressLevel(draftTactic.press)
    if (draftTactic.name.trim()) {
      const positions = draftTactic.positions.map((s) => ({ x: s.x, y: s.y }))
      const name = draftTactic.name.trim().slice(0, 20)
      const next = editingTacticId
        ? customTactics.map((t) =>
            t.id === editingTacticId
              ? { ...t, name, positions, press: draftTactic.press, style: draftTactic.style }
              : t,
          )
        : [
            ...customTactics,
            { id: `custom-${Date.now()}`, name, positions, press: draftTactic.press, style: draftTactic.style },
          ]
      setCustomTactics(next)
      saveCustomTactics(next)
    }
    setTacticModalOpen(false)
    setDraftTactic(null)
    setEditingTacticId(null)
  }

  function applyCustomTactic(tactic: CustomTactic) {
    setSelectedFormation('')
    setLineup((prev) =>
      prev.map((slot, i) => ({ ...slot, x: tactic.positions[i]?.x ?? slot.x, y: tactic.positions[i]?.y ?? slot.y })),
    )
    setTacticStyle(tactic.style)
    setPressLevel(tactic.press)
  }

  function deleteCustomTactic(id: string) {
    const next = customTactics.filter((t) => t.id !== id)
    setCustomTactics(next)
    saveCustomTactics(next)
  }

  function resetGame() {
    if (!confirm('진행 중인 게임을 초기화하고 처음부터 다시 시작할까요?')) return
    setStarted(false)
    setStep(1)
    setMaxStepReached(1)
    setSelectedTeamId(data.teams[0].id)
    setSelectedManagerId(data.managers[0].id)
    setLineup(buildLineup(data.teams[0].players, data.teams[0].formation))
    setBench(data.teams[0].players.slice(11))
    setSelectedFormation(data.teams[0].formation)
    setTacticStyle('balanced')
    setPressLevel('medium')
    setManagerStats({ fanSupport: 50, mediaRelation: 50, squadMorale: 50 })
    setMatchOutcome(null)
    setMatchKey((k) => k + 1)
    setFired(false)
    setMatchHistory([])
    setExpandedHistoryIndex(null)
    setGroupDrawRevealed(false)
    setTournament(null)
    setOpponentId(null)
    setCurrentRound('group')
  }

  return (
    <div className={`app ${topbarMenuOpen ? 'topbar-menu-open' : ''}`}>
      {!started ? (
        <>
          <header className="hero">
            <div className="hero-inner">
              <div className="hero-logo">
                <Logo size={88} inverted />
              </div>
              <span className="hero-eyebrow">🏆 16개국 월드컵 매니지먼트</span>
              <h1 className="game-title">
                THIS IS <span className="highlight">FOOTBALL</span>
              </h1>
              <p className="hero-tagline">나만의 전술로 승부하는 축구 감독 시뮬레이터</p>
              <p className="hero-sub">
                월드컵 데이터로 전술을 짜고, 경기를 지휘하고, 기자회견까지
                <br />
                감독의 90분을 직접 플레이하세요.
              </p>
              <div className="hero-flags">
                {data.teams.map((t, i) => (
                  <span
                    key={t.id}
                    className="hero-flag"
                    title={t.name}
                    style={{ animationDelay: `${0.55 + i * 0.025}s` }}
                  >
                    {t.trivia.flag}
                  </span>
                ))}
              </div>
              <div className="hero-stats">
                <div className="hero-stat" style={{ animationDelay: '0.9s' }}>
                  <span className="hero-stat-icon">⚽</span>
                  <strong>{data.teams.length}</strong>
                  <span>참가국</span>
                </div>
                <div className="hero-stat" style={{ animationDelay: '0.96s' }}>
                  <span className="hero-stat-icon">👔</span>
                  <strong>{data.managers.length}</strong>
                  <span>감독 유형</span>
                </div>
                <div className="hero-stat" style={{ animationDelay: '1.02s' }}>
                  <span className="hero-stat-icon">🧩</span>
                  <strong>{AVAILABLE_FORMATIONS.length}</strong>
                  <span>포메이션</span>
                </div>
                <div className="hero-stat" style={{ animationDelay: '1.08s' }}>
                  <span className="hero-stat-icon">🔄</span>
                  <strong>3</strong>
                  <span>교체 기회</span>
                </div>
              </div>
              <button
                type="button"
                className="pill active hero-start-btn"
                style={{ animationDelay: '1.2s' }}
                onClick={beginGame}
              >
                시작하기 →
              </button>
            </div>
            <span className="hero-sweep" aria-hidden="true" />
          </header>

          <section className="preview-gallery-section">
            <SectionHeading eyebrow="PREVIEW" title="게임 미리보기" />
            <div className="preview-gallery">
              {PREVIEWS.map((p) => (
                <div key={p.title} className="preview-card">
                  <div className="preview-card-frame">
                    <span className="preview-dot" />
                    <span className="preview-dot" />
                    <span className="preview-dot" />
                  </div>
                  <img src={p.src} alt={p.title} className="preview-card-img" loading="lazy" />
                  <div className="preview-card-caption">
                    <strong>{p.title}</strong>
                    <span>{p.desc}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="rules-card">
            <SectionHeading eyebrow="HOW TO PLAY" title="게임 진행 방식" />
            <ol className="rules-list">
              {RULES.map((rule, i) => (
                <li key={rule.title} className="rule-item">
                  <span className="rule-number">{i + 1}</span>
                  <div>
                    <div className="rule-title">
                      <span className="rule-icon">{rule.icon}</span> {rule.title}
                    </div>
                    <p className="rule-desc">{rule.desc}</p>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </>
      ) : (
        <header className="app-topbar">
          <div className="topbar-logo-wrap">
            <button
              type="button"
              className="topbar-logo"
              onClick={() => setTopbarMenuOpen((v) => !v)}
              aria-expanded={topbarMenuOpen}
              aria-label="메뉴 열기"
            >
              <Logo size={44} />
              <span className="topbar-wordmark">
                THIS IS <strong>FOOTBALL</strong>
              </span>
              <span className={`topbar-logo-caret ${topbarMenuOpen ? 'open' : ''}`}>▾</span>
            </button>
            {topbarMenuOpen && (
              <>
                <div className="topbar-menu-backdrop" onClick={() => setTopbarMenuOpen(false)} />
                <div className="topbar-menu">
                  <div className="topbar-menu-col">
                    <span className="topbar-menu-col-label">이동</span>
                    {STEP_LABELS.map((label, i) => {
                      const n = i + 1
                      return (
                        <button
                          key={label}
                          type="button"
                          className={`topbar-menu-link topbar-menu-step ${step === n ? 'active' : ''}`}
                          onClick={() => {
                            setTopbarMenuOpen(false)
                            goToStep(n)
                          }}
                        >
                          {n}. {label}
                        </button>
                      )
                    })}
                    <div className="topbar-menu-col-divider" />
                    <button
                      type="button"
                      className="topbar-menu-link danger"
                      onClick={() => {
                        setTopbarMenuOpen(false)
                        resetGame()
                      }}
                    >
                      다시하기
                    </button>
                  </div>
                  <div className="topbar-menu-col topbar-menu-col-info">
                    <span className="topbar-menu-col-label">팀 현황</span>
                    <span className="topbar-menu-info-line">
                      {team.trivia.flag} {team.name}
                    </span>
                    {filledLineup.length > 0 && (
                      <>
                        <span className="topbar-menu-info-line">
                          ⚔️ 공격력 {Math.round(clamp(computeRating(filledLineup).attack))}
                        </span>
                        <span className="topbar-menu-info-line">
                          🛡️ 수비력 {Math.round(clamp(computeRating(filledLineup).defense))}
                        </span>
                      </>
                    )}
                    <div className="topbar-menu-meters">
                      <div className="meter">
                        <span>팬 지지율</span>
                        <div className="meter-track">
                          <div className="meter-fill fan" style={{ width: `${managerStats.fanSupport}%` }} />
                        </div>
                        <span>{managerStats.fanSupport}</span>
                      </div>
                      <div className="meter">
                        <span>미디어 친밀도</span>
                        <div className="meter-track">
                          <div className="meter-fill media" style={{ width: `${managerStats.mediaRelation}%` }} />
                        </div>
                        <span>{managerStats.mediaRelation}</span>
                      </div>
                      <div className="meter">
                        <span>선수단 사기</span>
                        <div className="meter-track">
                          <div className="meter-fill morale" style={{ width: `${managerStats.squadMorale}%` }} />
                        </div>
                        <span>{managerStats.squadMorale}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
          <span className="topbar-spacer" aria-hidden="true" />
        </header>
      )}

      {started && (
        <>
          {fired && <p className="fired-banner fired-banner-standalone">팬 지지율이 바닥났습니다. 경질 위기입니다.</p>}

          {step === 1 && (
            <section className="team-select">
              <SectionHeading eyebrow="STEP 1" title="대표팀 선택" />
              {teamLocked && <p className="squad-hint">이미 대표팀을 선택해 이후에는 변경할 수 없습니다.</p>}
              <p className="squad-hint">지도에서 나라를 눌러 대표팀을 선택하세요.</p>
              <WorldMapPicker
                teams={data.teams}
                selectedTeamId={selectedTeamId}
                locked={teamLocked}
                onSelect={selectTeamFromMap}
              />
            </section>
          )}

          {teamInfoModalOpen && (
            <div className="team-info-modal-backdrop" onClick={() => setTeamInfoModalOpen(false)}>
              <div className="team-info-modal" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="tactic-modal-close team-info-modal-close"
                  aria-label="닫기"
                  onClick={() => setTeamInfoModalOpen(false)}
                >
                  ×
                </button>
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
                    <h2 className="trivia-team-name">
                      {team.trivia.flag} {team.name}
                    </h2>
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
                    <div className="trivia-odds">
                      <span className="trivia-odds-title">📊 예상 진출 확률</span>
                      <div className="trivia-odds-grid">
                        <div className="trivia-odds-item">
                          <span className="trivia-odds-value">{formatOdds(tournamentOdds.ro8)}</span>
                          <span className="trivia-odds-label">8강</span>
                        </div>
                        <div className="trivia-odds-item">
                          <span className="trivia-odds-value">{formatOdds(tournamentOdds.sf)}</span>
                          <span className="trivia-odds-label">4강</span>
                        </div>
                        <div className="trivia-odds-item">
                          <span className="trivia-odds-value">{formatOdds(tournamentOdds.final)}</span>
                          <span className="trivia-odds-label">결승</span>
                        </div>
                        <div className="trivia-odds-item champion">
                          <span className="trivia-odds-value">{formatOdds(tournamentOdds.champion)}</span>
                          <span className="trivia-odds-label">🏆 우승</span>
                        </div>
                      </div>
                      <p className="trivia-odds-hint">스쿼드 능력치 기반 예상치 — 실제 결과는 감독의 전술에 따라 달라집니다.</p>
                    </div>
                    <button type="button" className="pill active team-confirm-btn" onClick={confirmTeamAndAdvance}>
                      {team.name}(으)로 확정하고 다음 단계로
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 2 && (
            <section className="manager-select">
              <SectionHeading eyebrow="STEP 2" title="감독 유형 선택" />
              {managerLocked && <p className="squad-hint">이미 감독 유형을 선택해 이후에는 변경할 수 없습니다.</p>}
              <div className="manager-grid">
                {data.managers.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    disabled={managerLocked}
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

              <button type="button" className="pill active manager-confirm-btn" onClick={() => setStep(3)}>
                {managerLocked ? '다음 단계로' : `${manager.name}(으)로 확정하고 다음 단계로`}
              </button>

              <div className="famous-managers">
                <SectionHeading eyebrow="TRIVIA" title="🌍 세계의 명장들" />
                <div className="famous-managers-grid">
                  {FAMOUS_MANAGERS.map((m, i) => (
                    <button
                      key={m.name}
                      type="button"
                      className="famous-manager-card"
                      onClick={() => setFamousManagerIndex(i)}
                    >
                      <div className="famous-manager-head">
                        <img src={m.photo} alt={m.name} className="famous-manager-photo" loading="lazy" />
                        <div className="famous-manager-name">
                          {m.flag} {m.name}
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          )}

          {famousManagerIndex !== null && (
            <div className="famous-manager-modal-backdrop" onClick={() => setFamousManagerIndex(null)}>
              <div className="famous-manager-modal" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  className="tactic-modal-close famous-manager-modal-close"
                  aria-label="닫기"
                  onClick={() => setFamousManagerIndex(null)}
                >
                  ×
                </button>
                {(() => {
                  const m = FAMOUS_MANAGERS[famousManagerIndex]
                  return (
                    <>
                      <div className="famous-manager-modal-head">
                        <img src={m.photo} alt={m.name} className="famous-manager-modal-photo" />
                        <div>
                          <h2 className="famous-manager-modal-name">
                            {m.flag} {m.name}
                          </h2>
                          <div className="famous-manager-born">{m.born}</div>
                        </div>
                      </div>
                      <div className="famous-manager-tag">{m.tag}</div>
                      <div className="famous-manager-career-block">
                        <span className="famous-manager-career-label">⚽ 선수 경력</span>
                        <p className="famous-manager-career">{m.playerCareer}</p>
                      </div>
                      <div className="famous-manager-career-block">
                        <span className="famous-manager-career-label">📋 감독 경력</span>
                        <p className="famous-manager-career">{m.managerCareer}</p>
                      </div>
                      <p className="famous-manager-desc">{m.desc}</p>
                      <div className="famous-manager-modal-nav">
                        <button
                          type="button"
                          className="pill"
                          disabled={famousManagerIndex === 0}
                          onClick={() => setFamousManagerIndex((i) => (i !== null ? i - 1 : i))}
                        >
                          ← 이전
                        </button>
                        <button
                          type="button"
                          className="pill"
                          disabled={famousManagerIndex === FAMOUS_MANAGERS.length - 1}
                          onClick={() => setFamousManagerIndex((i) => (i !== null ? i + 1 : i))}
                        >
                          다음 →
                        </button>
                      </div>
                    </>
                  )
                })()}
              </div>
            </div>
          )}

          {step === 3 && (
            <section className="squad">
              <div className="squad-head-row">
                <SectionHeading eyebrow="STEP 3" title={`${team.name} 전술 보드`} />
                <button type="button" className="squad-next-link" onClick={() => goToStep(4)}>
                  {!groupKnown ? (
                    '조 추첨 하러 가기'
                  ) : (
                    <>
                      다음 경기 {opponent.trivia.flag} {opponent.name}
                    </>
                  )}
                  <span className="squad-next-link-arrow">→</span>
                </button>
              </div>

              <div className="squad-layout">
                <div className="squad-board">
                  <div className="tactic-group">
                    <span className="tactic-group-label">포메이션</span>
                    <div className="pill-row formation-pill-row">
                      {AVAILABLE_FORMATIONS.map((f) => (
                        <button
                          key={f}
                          type="button"
                          className={`pill ${f === selectedFormation ? 'active' : ''}`}
                          onClick={() => applyFormation(f)}
                        >
                          {f}
                          {f === team.formation ? ' (선호)' : ''}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="tactic-group custom-tactics-group">
                    <div className="tactic-group-head">
                      <span className="tactic-group-label">⭐ 나만의 전술</span>
                      <div className="tactic-group-actions">
                        {customTactics.length > 0 && (
                          <button
                            type="button"
                            className={`pill tactic-group-action ${tacticEditMode ? 'active' : ''}`}
                            onClick={() => setTacticEditMode((v) => !v)}
                          >
                            ✏️ 수정
                          </button>
                        )}
                        <button
                          type="button"
                          className="pill active tactic-group-action"
                          onClick={() => {
                            setTacticEditMode(false)
                            openTacticModal()
                          }}
                        >
                          + 새로 만들기
                        </button>
                      </div>
                    </div>
                    {tacticEditMode && (
                      <p className="squad-hint">수정할 전술을 선택하세요</p>
                    )}
                    {customTactics.length > 0 && (
                      <div className="pill-row">
                        {customTactics.map((t) => (
                          <span key={t.id} className="custom-tactic-chip">
                            <button
                              type="button"
                              className={`pill ${tacticEditMode ? 'edit-target' : ''}`}
                              onClick={() => {
                                if (tacticEditMode) {
                                  openTacticModalForEdit(t)
                                  setTacticEditMode(false)
                                } else {
                                  applyCustomTactic(t)
                                }
                              }}
                            >
                              {t.name}
                            </button>
                            <button
                              type="button"
                              className="custom-tactic-delete"
                              aria-label={`${t.name} 삭제`}
                              onClick={() => deleteCustomTactic(t.id)}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {(tacticStyle !== 'balanced' || pressLevel !== 'medium') && (
                    <div className={`shape-indicator ${tacticShiftValue < -0.5 ? 'attack' : tacticShiftValue > 0.5 ? 'defense' : ''}`}>
                      <span className="shape-indicator-icon">
                        {tacticShiftValue < -0.5 ? '▲' : tacticShiftValue > 0.5 ? '▼' : '●'}
                      </span>
                      나만의 전술 적용 중 — {TACTIC_STYLE_OPTIONS.find((opt) => opt.id === tacticStyle)?.label} ·{' '}
                      {PRESS_LEVEL_OPTIONS.find((opt) => opt.id === pressLevel)?.label} 압박
                    </div>
                  )}

                  <p className="squad-hint">
                    포메이션 위치는 고정되어 있습니다. 위치를 바꾸려면 나만의 전술을 만들어보세요. 선수를 탭하면
                    오른쪽에서 스탯을 확인할 수 있어요.
                  </p>

                  {lineup.length > 0 && (
                    <PitchBoard
                      lineup={lineup}
                      bench={bench}
                      onChange={(nextLineup, nextBench) => {
                        setLineup(nextLineup)
                        setBench(nextBench)
                      }}
                      tacticShift={tacticVisualShiftY(tacticStyle, pressLevel)}
                      locked
                      onSelectPlayer={setSelectedPlayerId}
                      selectedPlayerId={selectedPlayerId}
                    />
                  )}
                </div>

                <div className="squad-stats">
                  <SquadRatingSummary lineup={filledLineup} />
                  <h2 className="sub-heading">선발 라인업 ({filledLineup.length})</h2>
                  <div className="player-grid">
                    {filledLineup.map((p) => (
                      <PlayerCard
                        key={p.id}
                        player={p}
                        badge="선발"
                        selected={selectedPlayerId === p.id}
                        onSelect={() => setSelectedPlayerId(p.id)}
                      />
                    ))}
                  </div>

                  <h2 className="sub-heading">후보 ({bench.length})</h2>
                  <div className="player-grid">
                    {bench.map((p) => (
                      <PlayerCard
                        key={p.id}
                        player={p}
                        badge="후보"
                        selected={selectedPlayerId === p.id}
                        onSelect={() => setSelectedPlayerId(p.id)}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </section>
          )}

          {tacticModalOpen && draftTactic && (
            <div className="tactic-modal-backdrop" onClick={() => setTacticModalOpen(false)}>
              <div className="tactic-modal" onClick={(e) => e.stopPropagation()}>
                <div className="tactic-modal-head">
                  <h2>⭐ {editingTacticId ? '전술 수정하기' : '나만의 전술 만들기'}</h2>
                  <button
                    type="button"
                    className="tactic-modal-close"
                    aria-label="닫기"
                    onClick={() => setTacticModalOpen(false)}
                  >
                    ×
                  </button>
                </div>

                <label className="tactic-field">
                  <span className="tactic-field-label">전술 이름</span>
                  <input
                    type="text"
                    className="tactic-name-input"
                    value={draftTactic.name}
                    maxLength={20}
                    placeholder="예: 압박 4-3-3 (비워두면 저장 없이 적용만)"
                    onChange={(e) => setDraftTactic({ ...draftTactic, name: e.target.value })}
                  />
                </label>

                <div className="tactic-modal-section">
                  <span className="tactic-modal-section-label">🧩 포메이션 & 배치</span>
                  <div className="pill-row formation-pill-row">
                    {AVAILABLE_FORMATIONS.map((f) => (
                      <button
                        key={f}
                        type="button"
                        className={`pill ${f === draftTactic.formation ? 'active' : ''}`}
                        onClick={() => regenerateDraftPositions({ formation: f })}
                      >
                        {f}
                      </button>
                    ))}
                  </div>

                  <label className="tactic-field">
                    <span className="tactic-field-label">
                      라인 높이: {draftTactic.lineHeight > 0 ? '공격적 +' : draftTactic.lineHeight < 0 ? '수비적 ' : '균형 '}
                      {draftTactic.lineHeight !== 0 ? draftTactic.lineHeight : ''}
                    </span>
                    <input
                      type="range"
                      min={-SHAPE_DELTA_RANGE}
                      max={SHAPE_DELTA_RANGE}
                      value={draftTactic.lineHeight}
                      onChange={(e) => regenerateDraftPositions({ lineHeight: Number(e.target.value) })}
                    />
                    <div className="tactic-slider-labels">
                      <span>수비적</span>
                      <span>공격적</span>
                    </div>
                  </label>

                  <label className="tactic-field">
                    <span className="tactic-field-label">
                      폭: {draftTactic.width > 0 ? '넓게 +' : draftTactic.width < 0 ? '좁게 ' : '기본 '}
                      {draftTactic.width !== 0 ? draftTactic.width : ''}
                    </span>
                    <input
                      type="range"
                      min={-WIDTH_DELTA_RANGE}
                      max={WIDTH_DELTA_RANGE}
                      value={draftTactic.width}
                      onChange={(e) => regenerateDraftPositions({ width: Number(e.target.value) })}
                    />
                    <div className="tactic-slider-labels">
                      <span>좁게 (컴팩트)</span>
                      <span>넓게 (측면 활용)</span>
                    </div>
                  </label>

                  <PitchBoard
                    lineup={draftTactic.positions}
                    bench={[]}
                    hideBench
                    onChange={(next) => setDraftTactic({ ...draftTactic, positions: next })}
                    tacticShift={tacticVisualShiftY(draftTactic.style, draftTactic.press)}
                  />
                  <p className="tactic-modal-hint">선수를 직접 드래그하면 세부 위치를 자유롭게 조정할 수 있어요.</p>
                </div>

                <div className="tactic-modal-section">
                  <span className="tactic-modal-section-label">🧠 경기 운영</span>
                  <div className="pill-row">
                    {PRESS_LEVEL_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`pill ${opt.id === draftTactic.press ? 'active' : ''}`}
                        onClick={() => setDraftTactic({ ...draftTactic, press: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div className="pill-row" style={{ marginTop: '0.4rem' }}>
                    {TACTIC_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`pill ${opt.id === draftTactic.style ? 'active' : ''}`}
                        onClick={() => setDraftTactic({ ...draftTactic, style: opt.id })}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                  <div
                    className={`shape-indicator ${
                      tacticVisualShiftY(draftTactic.style, draftTactic.press) < -0.5
                        ? 'attack'
                        : tacticVisualShiftY(draftTactic.style, draftTactic.press) > 0.5
                          ? 'defense'
                          : ''
                    }`}
                    style={{ marginTop: '0.6rem', marginBottom: 0 }}
                  >
                    <span className="shape-indicator-icon">
                      {tacticVisualShiftY(draftTactic.style, draftTactic.press) < -0.5
                        ? '▲'
                        : tacticVisualShiftY(draftTactic.style, draftTactic.press) > 0.5
                          ? '▼'
                          : '●'}
                    </span>
                    {TACTIC_STYLE_OPTIONS.find((opt) => opt.id === draftTactic.style)?.label} ·{' '}
                    {PRESS_LEVEL_OPTIONS.find((opt) => opt.id === draftTactic.press)?.label} 압박
                  </div>
                </div>

                <div className="tactic-modal-footer">
                  {editingTacticId && (
                    <button
                      type="button"
                      className="pill tactic-modal-delete"
                      onClick={() => {
                        if (!confirm('이 전술을 삭제할까요?')) return
                        deleteCustomTactic(editingTacticId)
                        setTacticModalOpen(false)
                        setDraftTactic(null)
                        setEditingTacticId(null)
                      }}
                    >
                      🗑️ 삭제
                    </button>
                  )}
                  <button type="button" className="pill" onClick={() => setTacticModalOpen(false)}>
                    취소
                  </button>
                  <button type="button" className="pill active" onClick={confirmDraftTactic}>
                    {draftTactic.name.trim() ? '저장하고 적용' : '적용만 하기'}
                  </button>
                </div>
              </div>
            </div>
          )}

          {step === 4 && !tournament && (
            <section className="match-section">
              <SectionHeading eyebrow="STEP 4" title="대회 준비 중" />
              <p className="squad-hint" style={{ textAlign: 'center' }}>
                16개국 월드컵 데이터를 준비하고 있어요. 잠시 후 다시 시도해주세요.
              </p>
            </section>
          )}

          {step === 4 && tournament && stage && (
            <section className="match-section">
              <MatchupHeading
                {...(groupKnown
                  ? stageInfo(matchOutcome, stage, currentRound, opponent.name, tournament, selectedTeamId)
                  : { round: '조 추첨 진행 중', opponent: null })}
                team={team}
                opponentTeam={opponent}
              />
              <div className="match-section-inner">
              {groupKnown ? (
                <TournamentPanel state={tournament} teams={data.teams} stage={stage} />
              ) : (
                <p className="squad-hint" style={{ textAlign: 'center' }}>
                  조 추첨이 끝나면 조별 순위표가 표시됩니다.
                </p>
              )}

              <div className="match-layout">
                <div className="match-primary">
                  {matchOutcome !== null || stage.kind === 'group' || stage.kind === 'knockout' ? (
                    <>
                      {filledLineup.length < 11 ? (
                        <p className="squad-hint">경기를 시작하려면 필드에 11명을 모두 배치하세요. (현재 {filledLineup.length}명)</p>
                      ) : (
                        <>
                          <MatchSimulator
                            key={matchKey}
                            homeLineup={filledLineup}
                            bench={bench}
                            homeFormation={selectedFormation}
                            homeFlag={team.trivia.flag}
                            awayTeamName={opponent.name}
                            awayFlag={opponent.trivia.flag}
                            awayLineup={opponent.players.slice(0, 11)}
                            awayFormation={opponent.formation}
                            formationModifier={formationModifier}
                            varianceRange={varianceRange}
                            shapeDelta={shapeDelta}
                            tacticStyle={tacticStyle}
                            widthDelta={widthDelta}
                            press={pressLevel}
                            decisive={stage.kind === 'knockout'}
                            showDraw={matchHistory.length === 0 && !groupDrawRevealed}
                            onDrawComplete={() => setGroupDrawRevealed(true)}
                            drawGroupName={tournament.userGroupName}
                            drawGroupTeams={buildDrawGroupTeams(tournament, selectedTeamId, data.teams)}
                            homeRating={homeRating}
                            opponentRating={opponentRating}
                            onGoToTactics={() => goToStep(3)}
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
                          {matchOutcome && matchSummary && postMatchStage === 'summary' && (
                            <div className="press-modal-backdrop">
                              <div className="press-modal">
                                <MatchSummaryPanel
                                  log={matchSummary.log}
                                  homeLineup={matchSummary.homeLineup}
                                  awayLineup={opponent.players.slice(0, 11)}
                                  stats={matchSummary.stats}
                                  homeFlag={team.trivia.flag}
                                  awayFlag={opponent.trivia.flag}
                                  awayTeamName={opponent.name}
                                  onContinue={() => setPostMatchStage('press')}
                                  onDecline={handleDeclinePress}
                                />
                              </div>
                            </div>
                          )}
                          {matchOutcome && postMatchStage === 'press' && (
                            <div className="press-modal-backdrop">
                              <div className="press-modal">
                                <PressConference
                                  key={matchKey}
                                  manager={manager}
                                  outcome={matchOutcome}
                                  onComplete={handlePressComplete}
                                  onBusyChange={setPressAnswering}
                                />
                                {!pressAnswering && (
                                  <button
                                    type="button"
                                    className="pill active press-modal-next"
                                    onClick={handleNextMatchClick}
                                  >
                                    {stage.kind === 'champion'
                                      ? '최종 결과 보기'
                                      : stage.kind === 'eliminated'
                                        ? '대회 결과 보기'
                                        : '다음 경기'}
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                          {matchOutcome && postMatchStage === 'declined' && (
                            <div className="press-modal-backdrop">
                              <div className="press-modal">
                                <p className="press-declined-msg">
                                  🚫 기자회견을 거부했습니다.
                                  <br />
                                  미디어와의 관계가 나빠졌습니다.
                                </p>
                                <button type="button" className="pill active press-modal-next" onClick={nextMatch}>
                                  {stage.kind === 'champion'
                                    ? '최종 결과 보기'
                                    : stage.kind === 'eliminated'
                                      ? '대회 결과 보기'
                                      : '다음 경기'}
                                </button>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  ) : (
                    <div className={`tournament-end ${stage.kind === 'champion' ? 'champion' : 'eliminated'}`}>
                      {stage.kind === 'champion' ? (
                        <>
                          <h3>🏆 월드컵 우승!</h3>
                          <p>{team.name} 대표팀을 이끌고 정상에 올랐습니다. 축하합니다, 감독님!</p>
                        </>
                      ) : (
                        <>
                          <h3>대회 종료</h3>
                          <p>
                            {stage.round === 'group'
                              ? `아쉽게도 조별리그(${tournament.userGroupName}조)에서 탈락했습니다. 최종 순위 ${
                                  getUserGroupStanding(tournament).rank + 1
                                }위.`
                              : `${ROUND_LABELS[stage.round]}에서 탈락했습니다.`}
                          </p>
                        </>
                      )}
                      <button type="button" className="pill active" onClick={resetGame}>
                        새 대회 시작하기
                      </button>
                    </div>
                  )}
                </div>

                {matchHistory.length > 0 && (
                  <div className="match-side">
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
                  </div>
                )}
              </div>
              </div>
            </section>
          )}
        </>
      )}

      <footer className="app-footer">
        <div className="app-footer-brand">
          <Logo size={22} />
          <span>
            THIS IS <strong>FOOTBALL</strong>
          </span>
        </div>
        <p className="app-footer-note">
          실제 국가대표팀과 선수 이름을 모티브로 만든 팬메이드 가상 축구 감독 시뮬레이터입니다.
          <br />
          모든 능력치·기록은 창작된 가상의 수치이며, 특정 대회·구단·선수와의 공식적인 제휴 관계가 없습니다.
        </p>
        <p className="app-footer-copy">© 2026 THIS IS FOOTBALL</p>
      </footer>
    </div>
  )
}

function formatOdds(v: number): string {
  const rounded = Math.round(v)
  if (rounded > 0) return `${rounded}%`
  if (v <= 0) return '<0.1%'
  return `${v.toFixed(v < 1 ? 2 : 1)}%`
}

function buildDrawGroupTeams(
  tournament: TournamentState,
  userTeamId: string,
  teams: Team[],
): { name: string; flag?: string; matchday?: number }[] {
  const group = tournament.groups.find((g) => g.name === tournament.userGroupName)!
  const matchdayOf: Record<string, number> = {}
  group.schedule.forEach((pairs, mdIdx) => {
    const pair = pairs.find((p) => p.includes(userTeamId))
    if (pair) {
      const oppId = pair[0] === userTeamId ? pair[1] : pair[0]
      matchdayOf[oppId] = mdIdx + 1
    }
  })
  return group.teamIds
    .map((id) => teams.find((t) => t.id === id)!)
    .sort((a, b) => (a.id === userTeamId ? -1 : b.id === userTeamId ? 1 : 0))
    .map((t) => ({ name: t.name, flag: t.trivia.flag, matchday: matchdayOf[t.id] }))
}

function stageInfo(
  matchOutcome: MatchOutcome | null,
  liveStage: ReturnType<typeof getTournamentStage>,
  displayRound: 'group' | 'ro8' | 'sf' | 'final',
  opponentName: string,
  tournament: TournamentState,
  userTeamId: string,
): { round: string; opponent: string | null } {
  if (matchOutcome === null) {
    if (liveStage.kind === 'champion') return { round: '🏆 우승!', opponent: null }
    if (liveStage.kind === 'eliminated') return { round: '대회 결과', opponent: null }
  }
  if (displayRound !== 'group') return { round: ROUND_LABELS[displayRound], opponent: opponentName }
  const group = tournament.groups.find((g) => g.name === tournament.userGroupName)!
  const played = group.results.filter((r) => r.homeId === userTeamId || r.awayId === userTeamId).length
  return { round: `조별리그 (${played}/3)`, opponent: opponentName }
}

function MatchSummaryPanel({
  log,
  homeLineup,
  awayLineup,
  stats,
  homeFlag,
  awayFlag,
  awayTeamName,
  onContinue,
  onDecline,
}: {
  log: MatchEvent[]
  homeLineup: Player[]
  awayLineup: Player[]
  stats: MatchStats
  homeFlag?: string
  awayFlag?: string
  awayTeamName: string
  onContinue: () => void
  onDecline: () => void
}) {
  const ratings = computePlayerRatings(homeLineup, awayLineup, log).sort((a, b) => b.rating - a.rating)
  const mom = ratings[0]
  const statLines = [
    { label: '슈팅', home: stats.shots.home, away: stats.shots.away },
    { label: '유효 슈팅', home: stats.shotsOnTarget.home, away: stats.shotsOnTarget.away },
    { label: '패스 시도', home: stats.passes.home, away: stats.passes.away },
  ]
  return (
    <div className="match-summary">
      <p className="eyebrow">경기 결과 요약</p>
      {mom && (
        <div className="match-summary-mom">
          <span className="match-summary-mom-badge">🏅 MOM</span>
          <span className="match-summary-mom-flag">{mom.team === 'home' ? homeFlag ?? '🏳️' : awayFlag ?? '🏳️'}</span>
          <span className="match-summary-mom-name">{mom.name}</span>
          <span className="match-summary-mom-pos">{mom.position}</span>
          <span className="match-summary-mom-rating">{mom.rating.toFixed(1)}</span>
        </div>
      )}
      <div className="match-summary-stats">
        <div className="match-summary-stat-row">
          <span className="match-summary-stat-value">{stats.possession.home}%</span>
          <div className="match-summary-stat-track">
            <div className="match-summary-stat-fill home" style={{ width: `${stats.possession.home}%` }} />
            <div className="match-summary-stat-fill away" style={{ width: `${stats.possession.away}%` }} />
          </div>
          <span className="match-summary-stat-value">{stats.possession.away}%</span>
        </div>
        <span className="match-summary-stat-label">점유율</span>
        {statLines.map((row) => (
          <div key={row.label} className="match-summary-stat-line">
            <span className={row.home >= row.away ? 'lead' : ''}>{row.home}</span>
            <span className="match-summary-stat-line-label">{row.label}</span>
            <span className={row.away > row.home ? 'lead' : ''}>{row.away}</span>
          </div>
        ))}
      </div>
      <div className="match-ratings">
        <span className="match-ratings-title">⭐ 선수 평점</span>
        <div className="match-ratings-list">
          {ratings.map((r, i) => (
            <div
              key={r.id}
              className={`match-ratings-row ${i === 0 ? 'top' : ''} ${i === ratings.length - 1 ? 'bottom' : ''}`}
            >
              <span className="match-ratings-flag">{r.team === 'home' ? homeFlag ?? '🏳️' : awayFlag ?? '🏳️'}</span>
              <span className="match-ratings-name">{r.name}</span>
              <span className="match-ratings-pos">{r.position}</span>
              <span className={`match-ratings-value ${ratingTier(r.rating)}`}>{r.rating.toFixed(1)}</span>
            </div>
          ))}
        </div>
        <span className="match-ratings-hint">
          {homeFlag ?? '🏳️'} 우리 팀 · {awayFlag ?? '🏳️'} {awayTeamName}
        </span>
      </div>
      <div className="match-summary-actions">
        <button type="button" className="pill match-summary-decline" onClick={onDecline}>
          🚫 기자회견 거부
        </button>
        <button type="button" className="pill active match-summary-continue" onClick={onContinue}>
          기자회견으로 →
        </button>
      </div>
    </div>
  )
}

function MatchupHeading({
  round,
  opponent,
  team,
  opponentTeam,
}: {
  round: string
  opponent: string | null
  team: Team
  opponentTeam: Team
}) {
  if (!opponent) return <SectionHeading eyebrow="STEP 4" title={round} />
  return (
    <div className="matchup-heading">
      <p className="eyebrow">
        STEP 4 · {round}
      </p>
      <div className="matchup-row">
        <div className="matchup-side">
          <span className="matchup-flag">{team.trivia.flag}</span>
          <span className="matchup-name">{team.name}</span>
        </div>
        <span className="matchup-vs">VS</span>
        <div className="matchup-side">
          <span className="matchup-flag">{opponentTeam.trivia.flag}</span>
          <span className="matchup-name">{opponentTeam.name}</span>
        </div>
      </div>
    </div>
  )
}

function clamp(v: number) {
  return Math.max(0, Math.min(100, v))
}

export default App
