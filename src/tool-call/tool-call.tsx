import {
  type ComponentPropsWithoutRef,
  isValidElement,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Elapsed, formatDuration } from '../agent-run/time'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { highlightCode } from '../highlight'
import { useLocale } from '../look/locale'
import { ScrollArea } from '../scroll-area'
import { Fold } from '../thinking/fold'
import { useTook } from '../thinking/took'
import { countLines, start, written } from './written'
import './tool-call.css'

export type ToolCallState = 'approval' | 'running' | 'done' | 'failed' | 'refused'
export type ToolCallDecision = 'approve' | 'refuse'

export interface ToolCallLabels {
  states: Record<ToolCallState, string>
  input: string
  output: string
  error: string
  /** In the place of an output that is empty. */
  nothing: string
  copy: string
  copied: string
  copyFailed: string
  showAll: (lines: number) => string
  showLess: string
  approvalNeeded: string
  approve: string
  refuse: string
  /** Said after an answer, until `state` changes. */
  approved: string
  refused: string
  decisionFailed: string
  duration: (milliseconds: number) => string
}

const labelsIn = (locale: string | undefined): ToolCallLabels => ({
  states: {
    approval: 'needs your approval',
    running: 'running',
    done: 'done',
    failed: 'failed',
    refused: 'refused',
  },
  input: 'Input',
  output: 'Output',
  error: 'Error',
  nothing: 'Nothing came back',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Not copied',
  showAll: (lines) => (lines > 1 ? `Show all ${lines.toLocaleString(locale)} lines` : 'Show all'),
  showLess: 'Show less',
  approvalNeeded: 'Needs your approval',
  approve: 'Approve',
  refuse: 'Refuse',
  approved: 'Approved',
  refused: 'Refused',
  decisionFailed: 'Try again',
  duration: formatDuration,
})

export interface ToolCallProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'color'> {
  className?: string | undefined
  /** The name of the tool. */
  name: string
  /** What it does this time, in a few words, such as the file it reads. */
  summary?: ReactNode
  /** `approval` waits for `onDecision`, and `refused` is a call that never ran. */
  state: ToolCallState
  /** What the tool gets: any value, a text that is still streaming in, or an element of your own. */
  input?: unknown
  /** What the tool gave back: any value, text, or an element of your own such as a `Terminal`. */
  output?: unknown
  error?: ReactNode
  /** Why it asks, and what will happen. Shown above the two buttons. */
  reason?: ReactNode
  /**
   * Called when the reader answers. Change `state` in turn. If it returns a promise that rejects,
   * the reader can answer again.
   */
  onDecision?: ((decision: ToolCallDecision) => unknown) | undefined
  /** Called when `onDecision` fails. Without it the error goes to the global error handler. */
  onDecisionError?: ((error: unknown) => void) | undefined
  /** When it began, as `Date.now()` gives it. Counted from its first moment here when left out. */
  startedAt?: number | undefined
  /** Milliseconds it took. Measured here when left out, for a call that ends on this page. */
  duration?: number | undefined
  /** Left out, it is open while it asks for approval and after a failure. */
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  color?: Tone | undefined
  labels?: Partial<ToolCallLabels> | undefined
}

const SIGNALS: Record<ToolCallState, Signal> = {
  approval: 'open',
  running: 'busy',
  done: 'done',
  failed: 'failed',
  refused: 'open',
}

/** One use of a tool by a model: what it got, what came back, and a say in it before it runs. */
export function ToolCall({
  className,
  name,
  summary,
  state,
  input,
  output,
  error,
  reason,
  onDecision,
  onDecisionError,
  startedAt,
  duration,
  open: controlled,
  defaultOpen,
  onOpenChange,
  color,
  labels,
  ...rest
}: ToolCallProps) {
  const words = { ...labelsIn(useLocale()), ...labels }
  const [chosen, setChosen] = useState(defaultOpen)
  const open = controlled ?? chosen ?? (state === 'approval' || state === 'failed')
  const running = state === 'running'
  const { since, took } = useTook(running, startedAt, duration)
  const time = took === undefined ? undefined : words.duration(took)

  // How it ended, for a call that was not over yet when it came to this page.
  const [witnessed, setWitnessed] = useState(false)
  const over = state === 'done' || state === 'failed'
  useEffect(() => {
    if (!over) setWitnessed(true)
  }, [over])

  const part = (key: 'input' | 'output' | 'error', value: unknown, own: ReactNode) => (
    <Part key={key} kind={key} value={value} own={own} words={words} />
  )
  const parts: ReactNode[] = []
  if (input !== undefined) parts.push(part('input', input, elementOf(input)))
  if (output !== undefined) parts.push(part('output', output, elementOf(output)))
  if (error !== undefined && error !== null && error !== false) {
    parts.push(part('error', error, typeof error === 'string' ? undefined : error))
  }
  // The wire already says these two to the eye.
  const plain = state === 'done' || running

  return (
    <Fold
      {...rest}
      className={className ? `dw-tool ${className}` : 'dw-tool'}
      data-state={state}
      aria-busy={running || undefined}
      open={open}
      onOpenChange={(next) => {
        setChosen(next)
        onOpenChange?.(next)
      }}
      signal={SIGNALS[state]}
      color={color}
      title={
        <>
          <span className="dw-tool-name">{name}</span>
          {summary ? <span className="dw-tool-summary"> {summary}</span> : null}
          <span className="dw-hidden">, </span>
          <span className={plain ? 'dw-hidden' : 'dw-tool-state'}>{words.states[state]}</span>
          {time && !running ? <span className="dw-hidden">, {time}</span> : null}
        </>
      }
      time={
        running ? (
          since === undefined ? null : (
            <Elapsed since={since} format={words.duration} />
          )
        ) : time ? (
          <span aria-hidden="true">{time}</span>
        ) : null
      }
      after={
        <>
          {state === 'approval' ? (
            <Ask reason={reason} words={words} onDecision={onDecision} onError={onDecisionError} />
          ) : null}
          <span role="status" className="dw-hidden">
            {witnessed && over ? `${name}: ${words.states[state]}` : null}
          </span>
          <span role="alert" className="dw-hidden">
            {witnessed && state === 'approval' ? `${words.approvalNeeded}: ${name}` : null}
          </span>
        </>
      }
    >
      {parts.length > 0 ? <div className="dw-tool-parts">{parts}</div> : null}
    </Fold>
  )
}

const FEW_LINES = 8
const FEW_CHARACTERS = 1200
/** Coloured code takes an element for each word, and nobody looks for colours in more than this. */
const COLOURED = 20_000

const elementOf = (value: unknown): ReactNode => (isValidElement(value) ? value : undefined)

interface PartProps {
  kind: 'input' | 'output' | 'error'
  value: unknown
  /** Drawn as it is, in place of the value. */
  own: ReactNode
  words: ToolCallLabels
}

function Part({ kind, value, own, words }: PartProps) {
  const name = words[kind]
  const [whole, setWhole] = useState(false)
  const { text, json } = useMemo(
    () => (own === undefined ? written(value) : { text: '', json: false }),
    [own, value],
  )
  const some = start(text, FEW_LINES, FEW_CHARACTERS)
  const long = some.length < text.length
  const shown = whole ? text : some
  const code = (
    <pre className="dw-tool-text dw-syntax">
      {json && shown.length <= COLOURED ? <Coloured text={shown} /> : shown}
      {long && !whole ? <span className="dw-tool-more"> …</span> : null}
    </pre>
  )

  return (
    <div className="dw-tool-part" data-kind={kind}>
      <div className="dw-tool-part-head">
        <span>{name}</span>
        {text ? (
          <Button
            variant="quiet"
            size="small"
            aria-label={`${words.copy}: ${name}`}
            run={() => navigator.clipboard.writeText(text)}
            doneLabel={words.copied}
            failedLabel={words.copyFailed}
            // The button says that it failed. There is nothing more to do about it.
            onRunError={() => {}}
          >
            {words.copy}
          </Button>
        ) : null}
      </div>
      {own !== undefined ? (
        <div className="dw-tool-own">{own}</div>
      ) : text === '' ? (
        <p className="dw-tool-nothing">{words.nothing}</p>
      ) : whole ? (
        <ScrollArea label={name} className="dw-tool-scroll">
          {code}
        </ScrollArea>
      ) : (
        code
      )}
      {long ? (
        <Button
          variant="quiet"
          size="small"
          className="dw-tool-all"
          aria-expanded={whole}
          onClick={() => setWhole(!whole)}
        >
          {whole ? words.showLess : words.showAll(countLines(text))}
        </Button>
      ) : null}
    </div>
  )
}

function Coloured({ text }: { text: string }) {
  let at = 0
  return highlightCode(text, 'json').map((token) => {
    const key = at
    at += token.text.length
    return (
      <span key={key} data-kind={token.kind}>
        {token.text}
      </span>
    )
  })
}

interface AskProps {
  reason: ReactNode
  words: ToolCallLabels
  onDecision: ToolCallProps['onDecision']
  onError: ToolCallProps['onDecisionError']
}

function Ask({ reason, words, onDecision, onError }: AskProps) {
  const [answer, setAnswer] = useState<ToolCallDecision>()
  const [settled, setSettled] = useState(false)

  const decide = (decision: ToolCallDecision) => async () => {
    setAnswer(decision)
    try {
      await onDecision?.(decision)
      setSettled(true)
    } catch (error) {
      setAnswer(undefined)
      throw error
    }
  }

  return (
    <div className="dw-tool-ask">
      <span className="dw-tool-ask-label">{words.approvalNeeded}</span>
      {reason ? <div className="dw-tool-reason">{reason}</div> : null}
      {settled ? (
        <strong role="status">{answer === 'refuse' ? words.refused : words.approved}</strong>
      ) : onDecision ? (
        <Buttons>
          <Button
            run={decide('approve')}
            // Only the other one, because a disabled button loses the focus.
            disabled={answer === 'refuse'}
            doneLabel={words.approved}
            failedLabel={words.decisionFailed}
            onRunError={onError}
          >
            {words.approve}
          </Button>
          <Button
            variant="quiet"
            run={decide('refuse')}
            disabled={answer === 'approve'}
            doneLabel={words.refused}
            failedLabel={words.decisionFailed}
            onRunError={onError}
          >
            {words.refuse}
          </Button>
        </Buttons>
      ) : null}
    </div>
  )
}

/** They go once they are used, and the line they belong to takes the focus over. */
function Buttons({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = box.current
    // React cleans up before it takes the element off the page, so the focus is still in it.
    return () => {
      if (!element?.contains(document.activeElement)) return
      const call = element.closest<HTMLElement>('.dw-tool')
      const line = call?.querySelector<HTMLElement>('.dw-fold-trigger')
      if (!line) call?.setAttribute('tabindex', '-1')
      ;(line ?? call)?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div ref={box} className="dw-tool-buttons">
      {children}
    </div>
  )
}
