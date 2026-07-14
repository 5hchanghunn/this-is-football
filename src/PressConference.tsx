import { useState } from 'react'
import gameData from './data/players.json'
import type { AnswerTone, GameData, Manager, MatchOutcome } from './types'
import './PressConference.css'

const data = gameData as GameData

interface PressConferenceProps {
  manager: Manager
  outcome: MatchOutcome
  onComplete: (totals: { fanSupport: number; mediaRelation: number; squadMorale: number }) => void
}

const TONE_LABELS: Record<AnswerTone, string> = {
  defensive: '방어적으로 답한다',
  honest: '솔직하게 답한다',
  provocative: '도발적으로 답한다',
  humorous: '유머로 넘긴다',
}

export default function PressConference({ manager, outcome, onComplete }: PressConferenceProps) {
  const questions = data.pressQuestions[outcome]
  const availableTones = data.interviewStyleOptions[manager.interviewStyle]

  const [qIndex, setQIndex] = useState(0)
  const [chosenText, setChosenText] = useState<string | null>(null)
  const [totals, setTotals] = useState({ fanSupport: 0, mediaRelation: 0, squadMorale: 0 })
  const [done, setDone] = useState(false)

  const question = questions[qIndex]

  function handleAnswer(tone: AnswerTone) {
    const answer = question.answers[tone]
    if (!answer) return
    const next = {
      fanSupport: totals.fanSupport + answer.fanSupport,
      mediaRelation: totals.mediaRelation + answer.mediaRelation,
      squadMorale: totals.squadMorale + answer.squadMorale,
    }
    setTotals(next)
    setChosenText(answer.text)

    window.setTimeout(() => {
      setChosenText(null)
      if (qIndex + 1 < questions.length) {
        setQIndex((i) => i + 1)
      } else {
        setDone(true)
        onComplete(next)
      }
    }, 900)
  }

  return (
    <div className="press-conference">
      <h3>기자회견</h3>
      {!done ? (
        <>
          <p className="press-question">"{question.question}"</p>
          {chosenText ? (
            <p className="press-answer-preview">감독: "{chosenText}"</p>
          ) : (
            <div className="press-answers">
              {availableTones.map((tone) =>
                question.answers[tone] ? (
                  <button key={tone} type="button" className="pill" onClick={() => handleAnswer(tone)}>
                    {TONE_LABELS[tone]}
                  </button>
                ) : null
              )}
            </div>
          )}
          <p className="press-progress">
            질문 {qIndex + 1} / {questions.length}
          </p>
        </>
      ) : (
        <p className="press-done">기자회견이 종료되었습니다.</p>
      )}
    </div>
  )
}
