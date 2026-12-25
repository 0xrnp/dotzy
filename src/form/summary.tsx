import { type FocusEvent, type MouseEvent, type Ref, useId, useState } from 'react'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import type { Problem } from './problems'

export interface SummaryProps {
  ref: Ref<HTMLElement>
  problems: readonly Problem[]
  title: (left: number) => string
  changedLabel: string
  /** Puts the field on the page, if it is on a part that is not shown. */
  reveal?: ((target: HTMLElement) => void) | undefined
}

const WIRE = { taper: false, swell: 0.5, sag: 5, gap: 7, every: 60, still: true } as const

/** What is wrong, as links to the fields. Each correction lights a part of its wire. */
export function Summary({ ref, problems, title, changedLabel, reveal }: SummaryProps) {
  const titleId = useId()
  const [focused, setFocused] = useState(false)
  const left = problems.filter(({ changed }) => !changed).length
  const go = (event: MouseEvent, { target }: Problem) => {
    if (!target) return
    event.preventDefault()
    reveal?.(target)
    target.focus()
  }
  const onFocus = (event: FocusEvent) => setFocused(event.target === event.currentTarget)
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      className="dz-form-summary"
      onFocus={onFocus}
      onBlur={() => setFocused(false)}
    >
      <Wire
        className="dz-form-wire"
        signal={left > 0 ? 'strained' : 'lit'}
        // As under a field with an error, all of it is lit while the focus is here.
        value={left === 0 ? undefined : focused ? 1 : 1 - left / problems.length}
        options={WIRE}
      />
      <p id={titleId} className="dz-form-title">
        {title(left)}
      </p>
      <ul className="dz-form-problems">
        {problems.map((problem) => (
          <li key={`${problem.name} ${problem.label}`} data-changed={problem.changed || undefined}>
            {problem.target ? (
              <a href={`#${problem.target.id}`} onClick={(event) => go(event, problem)}>
                {problem.label ? `${problem.label}: ` : null}
                {problem.message}
              </a>
            ) : (
              problem.message
            )}
            {problem.changed ? (
              <span className="dz-form-changed">
                <Icon name="check" />
                {changedLabel}
              </span>
            ) : null}
          </li>
        ))}
      </ul>
    </section>
  )
}
