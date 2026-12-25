import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { CodeBlock, type CodeBlockProps } from '../code-block'
import { highlightCode } from '../highlight'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import './step-through.css'

export type StepValue = string | number | boolean | null

export interface CodeStep {
  /** The lines this step is about. The first line is 1. */
  lines: readonly number[]
  title: string
  text: string
  /** What the variables hold at this moment, by name. */
  values?: Readonly<Record<string, StepValue>> | undefined
  /** What the program has printed or returned by now. */
  output?: string | undefined
}

export interface StepThroughProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className'> {
  className?: string | undefined
  /** The code that is explained. */
  code: string
  /** Such as `ts`, for the `highlight` function. */
  language?: string | undefined
  /** Shown above the code. */
  filename?: string | undefined
  /** The lines of each step and what they do. */
  steps: readonly CodeStep[]
  /** Counts from 0. */
  step?: number | undefined
  defaultStep?: number | undefined
  onStepChange?: ((step: number) => void) | undefined
  /** Instead of the built in highlighter. */
  highlight?: CodeBlockProps['highlight']
  label?: string | undefined
  previousLabel?: string | undefined
  nextLabel?: string | undefined
  stepLabel?: ((step: number, total: number) => string) | undefined
  linesLabel?: ((lines: readonly number[]) => string) | undefined
  valuesLabel?: string | undefined
  changedLabel?: string | undefined
  outputLabel?: string | undefined
  allStepsLabel?: string | undefined
  emptyText?: string | undefined
}

const WIRE = { taper: false, swell: 0.5, glow: 0 } as const

/** `[2, 3, 4, 7]` reads as "Lines 2 to 4, 7". */
function describeLines(lines: readonly number[]) {
  const sorted = [...new Set(lines)].sort((a, b) => a - b)
  const runs: [number, number][] = []
  for (const line of sorted) {
    const run = runs.at(-1)
    if (run && run[1] === line - 1) run[1] = line
    else runs.push([line, line])
  }
  const text = runs.map(([a, b]) => (a === b ? `${a}` : `${a} to ${b}`)).join(', ')
  return sorted.length === 1 ? `Line ${text}` : `Lines ${text}`
}

/** The values of each step, with those that differ from the values shown before. */
function compare(steps: readonly CodeStep[]) {
  let before: CodeStep['values']
  const seen = new Map<string, number>()
  return steps.map(({ title, values }) => {
    // Steps have no id of their own, and two may share a title.
    const nth = seen.get(title) ?? 0
    seen.set(title, nth + 1)
    const rows = Object.entries(values ?? {}).map(([name, value]) => ({
      name,
      value: JSON.stringify(value),
      changed:
        before !== undefined && (!Object.hasOwn(before, name) || !Object.is(before[name], value)),
    }))
    before = values ?? before
    return { key: `${title} ${nth}`, rows }
  })
}

interface DetailsProps {
  step: CodeStep
  values: ReturnType<typeof compare>[number]['rows']
  valuesLabel: string
  changedLabel: string
  outputLabel: string
}

function Details({ step, values, valuesLabel, changedLabel, outputLabel }: DetailsProps) {
  return (
    <>
      <p className="dw-walk-text">{step.text}</p>
      {values.length > 0 ? (
        <table className="dw-walk-values">
          <caption>{valuesLabel}</caption>
          <tbody>
            {values.map(({ name, value, changed }) => (
              <tr key={name} data-changed={changed || undefined}>
                <th scope="row">{name}</th>
                <td>
                  <code>{value}</code>
                  {changed ? <span className="dw-walk-changed">{changedLabel}</span> : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : null}
      {step.output === undefined ? null : (
        <div className="dw-walk-output">
          <span>{outputLabel}</span>
          <pre>{step.output}</pre>
        </div>
      )}
    </>
  )
}

export function StepThrough({
  className,
  code,
  language,
  filename,
  steps,
  step: controlled,
  defaultStep = 0,
  onStepChange,
  highlight = (text) => highlightCode(text, language),
  label = 'Code, step by step',
  previousLabel = 'Previous',
  nextLabel = 'Next',
  stepLabel = (step, total) => `Step ${step} of ${total}`,
  linesLabel = describeLines,
  valuesLabel = 'Values now',
  changedLabel = 'changed',
  outputLabel = 'Output',
  allStepsLabel = 'All steps',
  emptyText = 'There are no steps yet',
  onKeyDown,
  ...rest
}: StepThroughProps) {
  const live = useLive()
  const [own, setOwn] = useState(defaultStep)
  const at = Math.max(0, Math.min(steps.length - 1, controlled ?? own))
  const step = steps[at]
  const read = compare(steps)
  const source = useRef<HTMLDivElement>(null)
  const lines = step?.lines.join() ?? ''

  const go = (next: number) => {
    const to = Math.max(0, Math.min(steps.length - 1, next))
    if (to === at) return
    setOwn(to)
    onStepChange?.(to)
  }

  // Scrolls the code box only. `scrollIntoView` would move the page under the reader too.
  useEffect(() => {
    const box = source.current?.querySelector('pre')
    const marks = box?.querySelectorAll('mark')
    const first = marks?.[0]
    const last = marks?.[marks.length - 1]
    if (!lines || !box || !first || !last) return
    const view = box.getBoundingClientRect()
    const top = first.getBoundingClientRect().top - view.top
    const bottom = last.getBoundingClientRect().bottom - view.top
    if (top >= 0 && bottom <= box.clientHeight) return
    const spare = Math.max(0, box.clientHeight - (bottom - top))
    box.scrollTop += top - spare / 2
  }, [lines])

  const keys = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event)
    const { key, target } = event
    // Arrows scroll the code when it has the focus.
    const scrolling = target instanceof Element && target.closest('pre, input, textarea')
    if (event.defaultPrevented || scrolling || event.altKey || event.ctrlKey || event.metaKey)
      return
    const to = { ArrowLeft: at - 1, ArrowRight: at + 1, Home: 0, End: steps.length - 1 }[key]
    if (to === undefined) return
    event.preventDefault()
    go(to)
  }

  const details = { valuesLabel, changedLabel, outputLabel }
  return (
    <section
      {...rest}
      className={className ? `dw-walk ${className}` : 'dw-walk'}
      aria-label={label}
      data-live={live || undefined}
      // It takes focus, so the arrow keys work before any button was pressed.
      tabIndex={live ? 0 : undefined}
      onKeyDown={keys}
    >
      <div className="dw-walk-stage">
        <div ref={source} className="dw-walk-code">
          <CodeBlock
            code={code}
            language={language}
            filename={filename}
            highlight={highlight}
            highlightLines={live ? (step?.lines ?? []) : []}
            lineNumbers
          />
        </div>
        {live && step ? (
          <>
            <div className="dw-walk-nav">
              <Wire className="dw-walk-wire" value={(at + 1) / steps.length} options={WIRE} />
              <Button
                variant="quiet"
                size="small"
                disabled={at === 0}
                focusableWhenDisabled
                onClick={() => go(at - 1)}
              >
                {previousLabel}
              </Button>
              <span className="dw-walk-count">{stepLabel(at + 1, steps.length)}</span>
              <Button
                variant="quiet"
                size="small"
                disabled={at === steps.length - 1}
                focusableWhenDisabled
                onClick={() => go(at + 1)}
              >
                {nextLabel}
              </Button>
            </div>
            <div className="dw-walk-note" aria-live="polite" aria-atomic="true">
              <span className="dw-hidden">{stepLabel(at + 1, steps.length)}. </span>
              <p className="dw-walk-title">{step.title}</p>
              <p className="dw-walk-lines">{linesLabel(step.lines)}</p>
              <Details step={step} values={read[at]?.rows ?? []} {...details} />
            </div>
          </>
        ) : null}
      </div>
      {steps.length === 0 ? <p className="dw-walk-empty">{emptyText}</p> : null}
      {steps.length > 0 ? (
        <div className="dw-walk-all">
          <p className="dw-walk-title">{allStepsLabel}</p>
          <ol>
            {steps.map((each, i) => (
              <li key={read[i]?.key}>
                <p className="dw-walk-title">{each.title}</p>
                <p className="dw-walk-lines">{linesLabel(each.lines)}</p>
                <Details step={each} values={read[i]?.rows ?? []} {...details} />
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  )
}
