import { useState } from 'react'
import type { Team } from './types'
import {
  computeStandings,
  fixtureWinner,
  getTopAssists,
  getTopScorers,
  type GroupInfo,
  type KnockoutMatch,
  type PlayerStat,
  type TournamentStage,
  type TournamentState,
} from './tournament'
import './TournamentPanel.css'

function teamLabel(teams: Team[], id: string) {
  const t = teams.find((x) => x.id === id)
  return t ? `${t.trivia.flag} ${t.name}` : id
}

function teamFlag(teams: Team[], id: string) {
  return teams.find((t) => t.id === id)?.trivia.flag ?? ''
}

function teamName(teams: Team[], id: string) {
  return teams.find((t) => t.id === id)?.name ?? id
}

function StatLeaderboard({
  title,
  icon,
  rows,
  teams,
  metric,
}: {
  title: string
  icon: string
  rows: PlayerStat[]
  teams: Team[]
  metric: 'goals' | 'assists'
}) {
  return (
    <div className="leaderboard">
      <h4>
        {icon} {title}
      </h4>
      {rows.length === 0 ? (
        <p className="leaderboard-empty">아직 기록 없음</p>
      ) : (
        <ol className="leaderboard-list">
          {rows.map((r, i) => (
            <li key={r.playerId} className="leaderboard-row">
              <span className="leaderboard-rank">{i + 1}</span>
              <span className="leaderboard-flag">{teamFlag(teams, r.teamId)}</span>
              <span className="leaderboard-name">{r.name}</span>
              <span className="leaderboard-count">{r[metric]}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function GroupTable({ group, teams, userTeamId }: { group: GroupInfo; teams: Team[]; userTeamId: string }) {
  const standings = computeStandings(group)
  return (
    <div className="group-table-wrap">
      <h3>{group.name}조 순위</h3>
      <table className="group-table">
        <thead>
          <tr>
            <th>팀</th>
            <th>경기</th>
            <th>승</th>
            <th>무</th>
            <th>패</th>
            <th>득실</th>
            <th>승점</th>
          </tr>
        </thead>
        <tbody>
          {standings.map((row, i) => (
            <tr key={row.teamId} className={`${row.teamId === userTeamId ? 'me' : ''} ${i < 2 ? 'qualify' : ''}`}>
              <td className="group-table-team">{teamLabel(teams, row.teamId)}</td>
              <td>{row.played}</td>
              <td>{row.win}</td>
              <td>{row.draw}</td>
              <td>{row.loss}</td>
              <td>{row.gd > 0 ? `+${row.gd}` : row.gd}</td>
              <td className="group-table-points">{row.points}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function BracketMatchCard({
  match,
  teams,
  userTeamId,
}: {
  match: KnockoutMatch
  teams: Team[]
  userTeamId: string
}) {
  const involvesUser = match.homeId === userTeamId || match.awayId === userTeamId
  const winnerId = match.result ? fixtureWinner(match.result) : null
  const decided = !!match.result
  const statusLabel = !decided ? '예정' : match.result!.penalties ? '종료 (승부차기)' : '풀타임'

  return (
    <div className={`bracket-card ${involvesUser ? 'me' : ''} ${decided ? '' : 'pending'}`}>
      <span className={`bracket-card-status ${decided ? 'done' : ''}`}>{statusLabel}</span>
      {(['homeId', 'awayId'] as const).map((key) => {
        const teamId = match[key]
        const goals = match.result ? (key === 'homeId' ? match.result.homeGoals : match.result.awayGoals) : null
        return (
          <div key={key} className={`bracket-card-row ${winnerId === teamId ? 'winner' : ''}`}>
            <span className="bracket-card-flag">{teamFlag(teams, teamId)}</span>
            <span className="bracket-card-name">{teamName(teams, teamId)}</span>
            <span className="bracket-card-score">{goals ?? ''}</span>
          </div>
        )
      })}
      {match.result?.penalties && (
        <span className="bracket-card-pk">
          승부차기 {match.result.penalties.homeGoals} : {match.result.penalties.awayGoals}
        </span>
      )}
    </div>
  )
}

function BracketRound({
  title,
  matches,
  teams,
  userTeamId,
}: {
  title: string
  matches: KnockoutMatch[]
  teams: Team[]
  userTeamId: string
}) {
  if (matches.length === 0) return null
  return (
    <div className="bracket-col">
      <h4>{title}</h4>
      <div className="bracket-col-matches">
        {matches.map((m) => (
          <BracketMatchCard key={m.id} match={m} teams={teams} userTeamId={userTeamId} />
        ))}
      </div>
    </div>
  )
}

export default function TournamentPanel({
  state,
  teams,
  stage,
}: {
  state: TournamentState
  teams: Team[]
  stage: TournamentStage
}) {
  const [showAllGroups, setShowAllGroups] = useState(false)
  const showBracket = stage.kind !== 'group' || state.ro8.length > 0
  const userGroup = state.groups.find((g) => g.name === state.userGroupName)!

  return (
    <div className="tournament-panel">
      <div className="tournament-panel-head">
        <span className="tournament-panel-label">조별리그 순위</span>
        <button type="button" className="pill tournament-toggle" onClick={() => setShowAllGroups((v) => !v)}>
          {showAllGroups ? '내 조만 보기' : '전체 대진표 보기'}
        </button>
      </div>

      {showAllGroups ? (
        <div className="group-table-grid">
          {state.groups.map((g) => (
            <GroupTable key={g.name} group={g} teams={teams} userTeamId={state.userTeamId} />
          ))}
        </div>
      ) : (
        <GroupTable group={userGroup} teams={teams} userTeamId={state.userTeamId} />
      )}
      <p className="group-table-hint">상위 2팀이 16강 토너먼트에 진출합니다.</p>

      {showBracket && (
        <div className="bracket-view">
          <BracketRound title="8강" matches={state.ro8} teams={teams} userTeamId={state.userTeamId} />
          <BracketRound title="4강" matches={state.sf} teams={teams} userTeamId={state.userTeamId} />
          <BracketRound title="결승" matches={state.final} teams={teams} userTeamId={state.userTeamId} />
        </div>
      )}

      {Object.keys(state.playerStats).length > 0 && (
        <div className="leaderboard-view">
          <StatLeaderboard title="득점왕" icon="⚽" rows={getTopScorers(state)} teams={teams} metric="goals" />
          <StatLeaderboard title="도움왕" icon="🎯" rows={getTopAssists(state)} teams={teams} metric="assists" />
        </div>
      )}
    </div>
  )
}
