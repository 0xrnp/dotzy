import { type ComponentPropsWithoutRef, type ReactNode, useId, useState } from 'react'
import { useLive } from '../article/use-live'
import { Mark } from '../look/dots'
import './quiz.css'

export interface QuizOption {
  id: string
  label: ReactNode
  correct?: boolean | undefined
  /** Why it is right, or why it is not. */
  explanation: ReactNode
}

export interface QuizProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className'> {
  className?: string | undefined
  question: ReactNode
  options: readonly QuizOption[]
  /** The id of the chosen option. */
  value?: string | null | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string) => void) | undefined
  rightLabel?: string | undefined
  wrongLabel?: string | undefined
  answersLabel?: string | undefined
  emptyText?: string | undefined
}

export function Quiz({
  className,
  question,
  options,
  value,
  defaultValue,
  onValueChange,
  rightLabel = 'Right',
  wrongLabel = 'Not right',
  answersLabel = 'Answers',
  emptyText = 'There are no answers to choose from yet',
  ...rest
}: QuizProps) {
  const live = useLive()
  const [own, setOwn] = useState(defaultValue ?? null)
  const chosen = value === undefined ? own : value
  const picked = options.find((option) => option.id === chosen)
  const questionId = useId()

  const answer = (option: QuizOption) => (
    <>
      <strong data-right={option.correct || undefined}>
        {option.correct ? rightLabel : wrongLabel}.
      </strong>{' '}
      {option.explanation}
    </>
  )

  return (
    <section
      {...rest}
      className={className ? `ww-quiz ${className}` : 'ww-quiz'}
      aria-labelledby={questionId}
    >
      <div id={questionId} className="ww-quiz-question">
        {question}
      </div>
      {options.length === 0 ? <p className="ww-quiz-empty">{emptyText}</p> : null}
      <ul className="ww-quiz-options">
        {options.map((option) => (
          <li key={option.id}>
            {live ? (
              <button
                type="button"
                className="ww-quiz-option"
                aria-pressed={option.id === chosen}
                data-right={option.correct || undefined}
                onClick={() => {
                  setOwn(option.id)
                  onValueChange?.(option.id)
                }}
              >
                <Mark chosen={option.id === chosen} />
                <span className="ww-quiz-label">{option.label}</span>
                {option.id === chosen ? (
                  <span className="ww-quiz-verdict">
                    {option.correct ? rightLabel : wrongLabel}
                  </span>
                ) : null}
              </button>
            ) : (
              <details>
                <summary>{option.label}</summary>
                <p>{answer(option)}</p>
              </details>
            )}
          </li>
        ))}
      </ul>
      {live ? (
        <>
          <div role="status" className="ww-quiz-status">
            {picked ? <p>{answer(picked)}</p> : null}
          </div>
          {options.length > 0 ? (
            <div className="ww-quiz-key">
              <p>{answersLabel}</p>
              <ol>
                {options.map((option) => (
                  <li key={option.id}>
                    {option.label}: {answer(option)}
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  )
}
