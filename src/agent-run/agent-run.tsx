import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import type { Signal } from '../engine/signal'
import { ScrollArea } from '../scroll-area'
import { JumpButton, useFollow } from '../scroll-area/follow'
import { Status } from '../status'
import { Links, Row } from './row'
import { arrange, type RunRow } from './rows'
import {
  type AgentStep,
  type AgentStepKind,
  type AgentStepState,
  everyStep,
  isPending,
  isStarted,
  summarize,
  type Toggled,
  tidy,
} from './steps'
import { Elapsed, formatDuration } from './time'
import './agent-run.css'

export type AgentDecision = 'approve' | 'deny'

export interface AgentRunLabels {
  /** Read out before a title, for people who cannot see how it is drawn. */
  kinds: Record<AgentStepKind, string>
  states: Record<AgentStepState, string>
  approvalNeeded: string
  approve: string
  deny: string
  approved: string
  denied: string
  decisionFailed: string
  steps: (count: number) => string
  failures: (count: number) => string
  duration: (milliseconds: number) => string
  follow: string
  /** The same, once nothing is running. */
  end: string
}

const LABELS: AgentRunLabels = {
  kinds: {
    think: 'Thought',
    tool: 'Tool',
    message: 'Message',
    agent: 'Agent',
    approval: 'Approval',
  },
  states: {
    waiting: 'waiting',
    running: 'running',
    done: 'done',
    failed: 'failed',
    stopped: 'stopped',
  },
  approvalNeeded: 'Needs your approval',
  approve: 'Approve',
  deny: 'Deny',
  approved: 'approved',
  denied: 'denied',
  decisionFailed: 'Try again',
  steps: (count) => `${count} ${count === 1 ? 'step' : 'steps'}`,
  failures: (count) => `${count} failed`,
  duration: formatDuration,
  follow: 'Back to the running step',
  end: 'Back to the end',
}

export interface AgentRunProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** What the run is for. */
  label: string
  /**
   * In the order they should be read. Change a step by replacing it: a step that is the same object
   * as before is not drawn again.
   */
  steps: readonly AgentStep[]
  /**
   * Called when the reader answers an approval. Update the step's state in turn. If the promise
   * rejects, the reader can answer again.
   */
  onDecision?: ((step: AgentStep, decision: AgentDecision) => unknown) | undefined
  /** Keeps the running step in view until the reader scrolls. Needs a height to scroll in. */
  follow?: boolean | undefined
  /** How many of the latest steps stay out of the summary lines. `Infinity` folds nothing. */
  keep?: number | undefined
  empty?: ReactNode
  labels?: Partial<AgentRunLabels> | undefined
}

type RunState = AgentStepState | 'approval'

const SIGNALS: Record<RunState, Signal> = {
  waiting: 'idle',
  running: 'busy',
  approval: 'open',
  done: 'done',
  failed: 'failed',
  stopped: 'open',
}

function stateOf(steps: readonly AgentStep[]): RunState {
  const all = [...everyStep(steps)]
  if (all.some(isPending)) return 'approval'
  if (all.some((step) => step.state === 'running')) return 'running'
  if (!all.some(isStarted)) return 'waiting'
  if (all.some((step) => step.state === 'waiting')) return 'running'
  return steps.at(-1)?.state ?? 'done'
}

/** So that the next step comes in where it can be seen. */
const ROOM_BELOW = 44

/** Leaves the view alone while a running step is in it, so two agents cannot tug at it. */
function aim(box: HTMLElement): number | null {
  const asks = box.querySelectorAll('[data-now="approval"]')
  const rows = [...(asks.length > 0 ? asks : box.querySelectorAll('[data-now]'))]
  const target = rows.at(-1)
  if (!target) return box.scrollHeight - box.clientHeight
  const view = box.getBoundingClientRect()
  const isInView = (row: Element) => {
    const { top, bottom } = row.getBoundingClientRect()
    return top >= view.top && bottom <= view.bottom
  }
  if (rows.length > 1 && rows.some(isInView)) return null
  const { top, bottom } = target.getBoundingClientRect()
  const below = bottom + ROOM_BELOW - view.bottom
  if (isInView(target) && below <= 0) return null
  // A tall row, such as an approval, is shown from its top.
  return box.scrollTop + Math.min(below, top - view.top)
}

/** Says what a person looking elsewhere would want to be told, and no more. */
function useNews(steps: readonly AgentStep[], label: string, words: AgentRunLabels) {
  const [news, setNews] = useState('')
  const before = useRef<ReadonlyMap<string, AgentStepState> | null>(null)
  const latest = useRef({ label, words })
  latest.current = { label, words }

  useEffect(() => {
    const now = new Map([...everyStep(steps)].map((step) => [step.id, step.state] as const))
    const known = before.current
    before.current = now
    if (!known) return
    const { label: name, words: say } = latest.current
    const lines: string[] = []
    for (const step of everyStep(steps)) {
      const changed = known.get(step.id) !== step.state
      if (changed && step.state === 'failed') lines.push(`${step.title}, ${say.states.failed}.`)
    }
    const wasOver = known.size > 0 && ![...known.values()].some(isOpen)
    if (now.size > 0 && ![...now.values()].some(isOpen) && !wasOver) {
      const state = steps.at(-1)?.state ?? 'done'
      lines.push(`${name}: ${say.states[state]}, ${say.steps(now.size)}.`)
    }
    if (lines.length > 0) setNews(lines.join(' '))
  }, [steps])

  return news
}
const isOpen = (state: AgentStepState) => state === 'waiting' || state === 'running'

export function AgentRun({
  className,
  label,
  steps,
  onDecision,
  follow: wanted = true,
  keep = 4,
  empty = 'Nothing has happened yet',
  labels,
  ...rest
}: AgentRunProps) {
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])
  const id = useId()
  const { content, box, following, away, settle, follow, release } = useFollow<HTMLDivElement>({
    enabled: wanted,
    aim,
  })

  const [toggled, setToggled] = useState<Toggled>(new Map())
  // Steps are put away while the run is only being watched. Once it is being read, by scrolling or
  // by keyboard, they stay where they are.
  const [basis, setBasis] = useState(steps)
  useLayoutEffect(() => {
    const reading = (wanted && !following) || content.current?.querySelector(':focus-visible')
    if (!reading) setBasis(steps)
  }, [steps, wanted, following, content])

  const { start, rows } = useMemo(
    () => arrange(steps, tidy(basis, keep, toggled), toggled),
    [steps, basis, keep, toggled],
  )
  const state = stateOf(steps)
  const total = summarize(steps)
  const news = useNews(steps, label, words)
  const asking = [...everyStep(steps)].filter(isPending)

  // A step can start without the content changing its size.
  useEffect(() => {
    if (rows.length > 0) settle()
  }, [rows, settle])

  const decide = useRef(onDecision)
  decide.current = onDecision
  const onAnswer = useCallback(
    (step: AgentStep, decision: AgentDecision) => decide.current?.(step, decision),
    [],
  )
  const onToggle = useCallback(
    (key: string, open: boolean) => {
      setToggled((all) => new Map(all).set(key, open))
      // Opening something is the start of reading it.
      if (open) release()
    },
    [release],
  )

  const onKeyDown = (event: KeyboardEvent) => {
    const { target, key } = event
    if (!(target instanceof HTMLElement) || !target.matches('.dz-run-toggle')) return
    const toggles = [...(content.current?.querySelectorAll<HTMLElement>('.dz-run-toggle') ?? [])]
    const at = toggles.indexOf(target)
    const open = target.getAttribute('aria-expanded') === 'true'
    let next: HTMLElement | undefined
    if (key === 'ArrowDown') next = toggles[at + 1]
    else if (key === 'ArrowUp') next = toggles[at - 1]
    else if (key === 'Home') next = toggles[0]
    else if (key === 'End') next = toggles.at(-1)
    else if (key === 'ArrowRight') {
      if (open) next = toggles[at + 1]
      else target.click()
    } else if (key === 'ArrowLeft') {
      if (open) target.click()
      else {
        const item = target.closest('li')?.parentElement?.closest('li')
        next = item?.querySelector<HTMLElement>('.dz-run-toggle') ?? undefined
      }
    } else return
    event.preventDefault()
    next?.focus()
  }

  const list = (items: readonly RunRow[], top = false) => (
    <ol className="dz-run-list" onKeyDown={top ? onKeyDown : undefined}>
      {items.map(({ key, links, fold, children, ...row }) => (
        <li key={key}>
          <Row
            {...row}
            rowKey={key}
            fold={fold && JSON.stringify(fold)}
            links={JSON.stringify(links)}
            detailId={`${id}${key}`}
            labels={words}
            onToggle={onToggle}
            onDecision={onDecision ? onAnswer : undefined}
          />
          {children.length > 0 ? list(children) : null}
        </li>
      ))}
    </ol>
  )

  return (
    <div
      {...rest}
      className={className ? `dz-run ${className}` : 'dz-run'}
      data-state={state}
      aria-busy={state === 'running' || undefined}
    >
      <div className="dz-run-head">
        <span className="dz-run-label">{label}</span>
        <span className="dz-run-summary">
          <Status signal={SIGNALS[state]}>
            {state === 'approval' ? words.approvalNeeded : words.states[state]}
          </Status>
          <span>
            {words.steps(total.count)}
            {total.from === undefined ? null : state === 'running' || state === 'approval' ? (
              <>
                {', '}
                <Elapsed since={total.from} format={words.duration} />
              </>
            ) : total.to === undefined ? null : (
              `, ${words.duration(total.to - total.from)}`
            )}
          </span>
        </span>
      </div>
      <ScrollArea label={label} className="dz-run-scroll">
        <div ref={content} className="dz-run-content">
          {rows.length > 0 ? (
            <>
              <div className="dz-run-start" aria-hidden="true">
                <span className="dz-run-rail">
                  <Links links={JSON.stringify(start)} />
                </span>
              </div>
              {list(rows, true)}
            </>
          ) : (
            <p className="dz-run-empty">{empty}</p>
          )}
        </div>
      </ScrollArea>
      <JumpButton
        shown={away}
        onClick={() => {
          follow()
          box()?.focus({ preventScroll: true })
        }}
      >
        {asking.length > 0 ? words.approvalNeeded : state === 'running' ? words.follow : words.end}
      </JumpButton>
      <span role="status" className="dz-hidden">
        {news}
      </span>
      <span role="alert" className="dz-hidden">
        {asking.map((step) => `${words.approvalNeeded}: ${step.title}`).join('. ')}
      </span>
    </div>
  )
}
