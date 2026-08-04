import { useEffect, useMemo, useState } from 'react'
import gameData from './data/players.json'
import type { AnswerTone, GameData, Manager, MatchOutcome, PressQuestion } from './types'
import './PressConference.css'

const data = gameData as GameData

interface PressConferenceProps {
  manager: Manager
  outcome: MatchOutcome
  onComplete: (totals: { fanSupport: number; mediaRelation: number; squadMorale: number }) => void
  /** Fires while an answer's transition text is showing, so the parent can hide
   * the "다음 경기" button and avoid a premature/accidental skip mid-answer. */
  onBusyChange?: (busy: boolean) => void
}

const TONE_LABELS: Record<AnswerTone, string> = {
  defensive: '방어적으로 답한다',
  honest: '솔직하게 답한다',
  provocative: '도발적으로 답한다',
  humorous: '유머로 넘긴다',
}

const QUESTIONS_PER_CONFERENCE = 2
const FREE_TEXT_EFFECT = { fanSupport: 2, mediaRelation: 2, squadMorale: 1 }

function pickRandomQuestions(pool: PressQuestion[], count: number): PressQuestion[] {
  const shuffled = [...pool].sort(() => Math.random() - 0.5)
  return shuffled.slice(0, Math.min(count, shuffled.length))
}

export default function PressConference({ manager, outcome, onComplete, onBusyChange }: PressConferenceProps) {
  const questions = useMemo(
    () => pickRandomQuestions(data.pressQuestions[outcome], QUESTIONS_PER_CONFERENCE),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [outcome],
  )
  const availableTones = data.interviewStyleOptions[manager.interviewStyle]

  const [qIndex, setQIndex] = useState(0)
  const [chosenText, setChosenText] = useState<string | null>(null)
  const [totals, setTotals] = useState({ fanSupport: 0, mediaRelation: 0, squadMorale: 0 })
  const [done, setDone] = useState(false)
  const [freeText, setFreeText] = useState('')
  const [freeTextMode, setFreeTextMode] = useState(false)

  useEffect(() => {
    onBusyChange?.(chosenText !== null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenText])

  const question = questions[qIndex]

  function advance(next: { fanSupport: number; mediaRelation: number; squadMorale: number }, text: string) {
    setTotals(next)
    setChosenText(text)
    setFreeTextMode(false)
    setFreeText('')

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

  function handleAnswer(tone: AnswerTone) {
    const answer = question.answers[tone]
    if (!answer) return
    advance(
      {
        fanSupport: totals.fanSupport + answer.fanSupport,
        mediaRelation: totals.mediaRelation + answer.mediaRelation,
        squadMorale: totals.squadMorale + answer.squadMorale,
      },
      answer.text,
    )
  }

  function handleFreeTextSubmit() {
    const text = freeText.trim()
    if (!text) return
    advance(
      {
        fanSupport: totals.fanSupport + FREE_TEXT_EFFECT.fanSupport,
        mediaRelation: totals.mediaRelation + FREE_TEXT_EFFECT.mediaRelation,
        squadMorale: totals.squadMorale + FREE_TEXT_EFFECT.squadMorale,
      },
      text,
    )
  }

  return (
    <div className="press-conference">
      <h3>기자회견</h3>
      {!done ? (
        <>
          <p className="press-question">"{question.question}"</p>
          {chosenText ? (
            <p className="press-answer-preview">감독: "{chosenText}"</p>
          ) : freeTextMode ? (
            <div className="press-freetext">
              <textarea
                className="press-freetext-input"
                value={freeText}
                onChange={(e) => setFreeText(e.target.value)}
                placeholder="직접 답변을 입력해보세요..."
                rows={3}
                maxLength={140}
                autoFocus
              />
              <div className="press-freetext-actions">
                <button type="button" className="pill" onClick={() => setFreeTextMode(false)}>
                  취소
                </button>
                <button type="button" className="pill active" disabled={!freeText.trim()} onClick={handleFreeTextSubmit}>
                  답변 제출
                </button>
              </div>
            </div>
          ) : (
            <div className="press-answers">
              {availableTones.map((tone) =>
                question.answers[tone] ? (
                  <button key={tone} type="button" className="pill" onClick={() => handleAnswer(tone)}>
                    {TONE_LABELS[tone]}
                  </button>
                ) : null
              )}
              <button type="button" className="pill freetext-toggle" onClick={() => setFreeTextMode(true)}>
                ✏️ 직접 답변하기
              </button>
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
