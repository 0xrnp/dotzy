import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Mark } from '../look/dots'
import { useOverflows } from '../table/table'
import './compare.css'

export type Answer = 'yes' | 'no' | 'partly'

export interface CompareOption {
  id: string
  name: string
  summary?: string | undefined
}

export interface CompareCell {
  answer?: Answer | undefined
  text?: ReactNode
}

export interface CompareRow {
  id: string
  label: string
  /** By option id. A missing one says it is not known. */
  values: Readonly<Record<string, Answer | CompareCell>>
}

export interface CompareProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** What is being compared. */
  label: string
  options: readonly CompareOption[]
  /** One question for each row, with an answer for each option. */
  rows: readonly CompareRow[]
  /** What you would choose, and why. */
  verdict?: ReactNode
  /** The option the verdict picks. */
  pick?: string | undefined
  criterionLabel?: string | undefined
  answerLabels?: Partial<Record<Answer, string>> | undefined
  unknownLabel?: string | undefined
  pickLabel?: string | undefined
  verdictLabel?: string | undefined
  emptyText?: string | undefined
}

const ANSWERS: Record<Answer, string> = { yes: 'Yes', no: 'No', partly: 'Partly' }
const MARKS: Record<Answer, boolean | 'some'> = { yes: true, partly: 'some', no: false }

export function Compare({
  className,
  label,
  options,
  rows,
  verdict,
  pick,
  criterionLabel = 'Criterion',
  answerLabels,
  unknownLabel = 'Not known',
  pickLabel = 'my pick',
  verdictLabel = 'Verdict',
  emptyText = 'Nothing to compare yet',
  ...rest
}: CompareProps) {
  const [box, scrolls] = useOverflows<HTMLDivElement>()
  const empty = options.length === 0 || rows.length === 0

  const name = (option: CompareOption) => (
    <>
      <span className="dz-compare-name">{option.name}</span>
      {option.id === pick ? <span className="dz-compare-pick">{pickLabel}</span> : null}
    </>
  )
  const cell = (row: CompareRow, option: CompareOption) => {
    const value = row.values[option.id]
    const { answer, text } =
      typeof value === 'string' ? { answer: value, text: null } : (value ?? {})
    if (!answer && !text) return <span className="dz-compare-unknown">{unknownLabel}</span>
    return (
      <>
        {answer ? (
          <span className="dz-compare-answer" data-answer={answer}>
            <Mark chosen={MARKS[answer]} />
            {answerLabels?.[answer] ?? ANSWERS[answer]}
          </span>
        ) : null}
        {text ? <span className="dz-compare-text">{text}</span> : null}
      </>
    )
  }

  return (
    <div {...rest} className={className ? `dz-compare ${className}` : 'dz-compare'}>
      {empty ? (
        <p className="dz-compare-unknown">{emptyText}</p>
      ) : (
        <>
          {/* Wide: a table. Narrow: the same, one criterion after another. CSS shows one. */}
          <div ref={box} className="dz-compare-wide" {...(scrolls ? { tabIndex: 0 } : {})}>
            <table>
              <caption>{label}</caption>
              <thead>
                <tr>
                  <th scope="col">{criterionLabel}</th>
                  {options.map((option) => (
                    <th key={option.id} scope="col" data-pick={option.id === pick || undefined}>
                      {name(option)}
                      {option.summary ? (
                        <span className="dz-compare-summary">{option.summary}</span>
                      ) : null}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.label}</th>
                    {options.map((option) => (
                      <td key={option.id} data-pick={option.id === pick || undefined}>
                        {cell(row, option)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="dz-compare-narrow">
            <p className="dz-compare-caption">{label}</p>
            <ul>
              {options.map((option) => (
                <li key={option.id}>
                  {name(option)}
                  {option.summary ? (
                    <span className="dz-compare-summary">{option.summary}</span>
                  ) : null}
                </li>
              ))}
            </ul>
            {rows.map((row) => (
              <dl key={row.id}>
                <dt>{row.label}</dt>
                {options.map((option) => (
                  <dd key={option.id} data-pick={option.id === pick || undefined}>
                    <span className="dz-compare-of">{option.name}: </span>
                    {cell(row, option)}
                  </dd>
                ))}
              </dl>
            ))}
          </div>
        </>
      )}
      {verdict ? (
        <div className="dz-compare-verdict">
          <strong>{verdictLabel}: </strong>
          {verdict}
        </div>
      ) : null}
    </div>
  )
}
