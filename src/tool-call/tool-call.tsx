import {
  type ComponentPropsWithoutRef,
  isValidElement,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useReducer,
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
import { exact, readable, visibleIn } from '../thinking/visible'
import { useQuestions } from './questions'
import { countLines, start, type Written, written } from './written'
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
  /** When the call is another one than the reader saw first, before they gave an answer. */
  changed: string
  /** Beside the buttons, when the input is out of sight. */
  inputFolded: string
  /** The same for a long input of which only the start is there. */
  inputCut: (shown: number, all: number) => string
  /** For an input that is too long or too deep to show, or that cannot be read. */
  inputPartly: string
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
  changed: 'This has changed. Read it again',
  inputFolded: 'The input is folded',
  inputCut: (shown, all) =>
    shown < all
      ? `${shown} of ${all.toLocaleString(locale)} lines of the input shown`
      : 'Only the start of the input is shown',
  inputPartly: 'Some of the input cannot be shown',
  duration: formatDuration,
})

export interface ToolCallProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'color'> {
  className?: string | undefined
  /** The name of the tool. */
  name: string
  /** What it does this time, in a few words, such as the file it reads. */
  summary?: ReactNode
  /**
   * `approval` waits for `onDecision`, and `refused` is a call that never ran. Give each call a
   * `key` of its own, so that the answer to one is never taken for that to the next.
   */
  state: ToolCallState
  /**
   * What the tool gets: any value, a text that is still streaming in, or an element of your own.
   * A change inside an element cannot be seen from here, so give the call another `key` with it.
   */
  input?: unknown
  /** What the tool gave back: any value, text, or an element of your own such as a `Terminal`. */
  output?: unknown
  error?: ReactNode
  /** Why it asks, and what will happen. Shown above the two buttons. */
  reason?: ReactNode
  /**
   * Called when the reader answers, with the `input` that they saw. Run that one, and change
   * `state` in turn. If it returns a promise that rejects, the reader can answer again.
   */
  onDecision?: ((decision: ToolCallDecision, input: unknown) => unknown) | undefined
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

  const asks = state === 'approval'
  const kept = useMemo(() => (asks ? undefined : writtenOf(input)), [asks, input])
  // A page can write into the object that it gave, so what is asked about is read each time.
  const given = asks ? writtenOf(input) : kept
  const [, drawAgain] = useReducer((n: number) => n + 1, 0)
  // All that someone goes by. When one of these is another, so is the question.
  const about = asks ? JSON.stringify([name, textOf(summary), textOf(reason), given?.text]) : null
  const [question, setQuestion] = useState({ about, count: 0, isChanged: false })
  const [answered, setAnswered] = useState(-1)
  if (question.about !== about) {
    const isOpen = question.about !== null && about !== null && answered !== question.count
    setQuestion({ about, count: question.count + 1, isChanged: isOpen })
  }

  const [whole, setWhole] = useState<ReadonlySet<PartKind>>(new Set())
  const part = (kind: PartKind, value: unknown, own: ReactNode) => (
    <Part
      key={kind}
      kind={kind}
      value={value}
      known={kind === 'input' ? given : undefined}
      own={own}
      words={words}
      busy={running && kind === 'output'}
      whole={whole.has(kind)}
      onWhole={(next) =>
        setWhole(
          (before) => new Set(next ? [...before, kind] : [...before].filter((k) => k !== kind)),
        )
      }
    />
  )
  const unseen: string[] = []
  if (question.isChanged) unseen.push(words.changed)
  if (input !== undefined && !open) unseen.push(words.inputFolded)
  else if (given && !whole.has('input')) {
    const some = start(given.text, FEW_LINES, FEW_CHARACTERS)
    if (some.length < given.text.length) {
      unseen.push(words.inputCut(countLines(some), countLines(given.text)))
    }
  }
  if (given && !given.isWhole) unseen.push(words.inputPartly)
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
      className={className ? `dz-tool ${className}` : 'dz-tool'}
      data-state={state}
      open={open}
      onOpenChange={(next) => {
        setChosen(next)
        onOpenChange?.(next)
      }}
      signal={SIGNALS[state]}
      color={color}
      title={
        <>
          <bdi className="dz-tool-name">{readable(name)}</bdi>
          {summary ? (
            <span className="dz-tool-summary">
              {' '}
              <bdi>{visibleIn(summary, exact)}</bdi>
            </span>
          ) : null}
          <span className="dz-hidden">, </span>
          <span className={plain ? 'dz-hidden' : 'dz-tool-state'}>{words.states[state]}</span>
          {time && !running ? <span className="dz-hidden">, {time}</span> : null}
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
          {asks ? (
            <Ask
              key={question.count}
              reason={visibleIn(reason, readable)}
              unseen={unseen}
              words={words}
              onDecision={onDecision && ((decision) => onDecision(decision, input))}
              isAsShown={() => {
                if (writtenOf(input)?.text === given?.text) return true
                drawAgain()
                return false
              }}
              onAnswered={() => setAnswered(question.count)}
              onError={onDecisionError}
            />
          ) : null}
          <span role="status" className="dz-hidden">
            {witnessed && over ? `${readable(name)}: ${words.states[state]}` : null}
          </span>
          <span role="alert" className="dz-hidden">
            {witnessed && asks ? (
              // Another element for another question, so that it is read out again.
              <span key={question.count}>
                {question.isChanged ? `${words.changed}: ` : null}
                {words.approvalNeeded}: {readable(name)}
              </span>
            ) : null}
          </span>
        </>
      }
    >
      {parts.length > 0 ? <div className="dz-tool-parts">{parts}</div> : null}
    </Fold>
  )
}

const FEW_LINES = 8
const FEW_CHARACTERS = 1200
/** Coloured code takes an element for each word, and nobody looks for colours in more than this. */
const COLOURED = 20_000

const writtenOf = (input: unknown) =>
  input === undefined || isValidElement(input) ? undefined : written(input)
const elementOf = (value: unknown): ReactNode => (isValidElement(value) ? value : undefined)

/** Only text can be compared. An element is another one in every render. */
const textOf = (node: ReactNode) =>
  typeof node === 'string' || typeof node === 'number' ? node : undefined

type PartKind = 'input' | 'output' | 'error'
interface PartProps {
  kind: PartKind
  value: unknown
  /** The value as text, when it is known already. */
  known: Written | undefined
  /** Drawn as it is, in place of the value. */
  own: ReactNode
  words: ToolCallLabels
  /** Also what is folded because it is long. */
  whole: boolean
  /** More of it is on its way. */
  busy: boolean
  onWhole: (whole: boolean) => void
}

function Part({ kind, value, known, own, words, whole, busy, onWhole }: PartProps) {
  const name = words[kind]
  const { text, json } = useMemo(
    () => known ?? (own === undefined ? written(value) : { text: '', json: false }),
    [known, own, value],
  )
  const some = start(text, FEW_LINES, FEW_CHARACTERS)
  const long = some.length < text.length
  const shown = whole ? text : some
  const code = (
    <pre className="dz-tool-text dz-syntax" aria-busy={busy || undefined}>
      {json && shown.length <= COLOURED ? <Coloured text={shown} /> : exact(shown)}
      {long && !whole ? <span className="dz-tool-more"> …</span> : null}
    </pre>
  )

  return (
    <div className="dz-tool-part" data-kind={kind}>
      <div className="dz-tool-part-head">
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
        <div className="dz-tool-own">{own}</div>
      ) : text === '' ? (
        <p className="dz-tool-nothing">{words.nothing}</p>
      ) : whole ? (
        <ScrollArea label={name} className="dz-tool-scroll">
          {code}
        </ScrollArea>
      ) : (
        code
      )}
      {long ? (
        <Button
          variant="quiet"
          size="small"
          className="dz-tool-all"
          aria-expanded={whole}
          onClick={() => onWhole(!whole)}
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
        {exact(token.text)}
      </span>
    )
  })
}

interface AskProps {
  reason: ReactNode
  /** What the reader does not see of what they decide about. */
  unseen: readonly string[]
  words: ToolCallLabels
  onDecision: ((decision: ToolCallDecision) => unknown) | undefined
  /** Whether the input is still the one on the screen. If not, it is drawn again. */
  isAsShown: () => boolean
  onAnswered: () => void
  onError: ToolCallProps['onDecisionError']
}

function Ask({ reason, unseen, words, onDecision, isAsShown, onAnswered, onError }: AskProps) {
  const unseenId = useId()
  const questions = useQuestions()
  useLayoutEffect(() => questions.show([['', []]]), [questions])
  const isGone = useRef(false)
  useEffect(() => {
    isGone.current = false
    return () => {
      isGone.current = true
    }
  }, [])
  const [answer, setAnswer] = useState<ToolCallDecision>()
  const [settled, setSettled] = useState(false)

  const decide = (decision: ToolCallDecision) => async () => {
    setAnswer(decision)
    try {
      await onDecision?.(decision)
      setSettled(true)
      onAnswered()
    } catch (error) {
      setAnswer(undefined)
      // The button says nothing any more once another question has taken its place.
      if (isGone.current) (onError ?? reportError)(error)
      throw error
    }
  }

  const answers = {
    'aria-describedby': unseen.length > 0 ? unseenId : undefined,
    onClick: (event: MouseEvent) => {
      if (!questions.counts('', event) || !isAsShown()) event.preventDefault()
    },
    onKeyDown: (event: KeyboardEvent) => {
      // A button that is held down would be pressed again and again.
      if (event.repeat && event.key === 'Enter') event.preventDefault()
    },
  }

  return (
    <div className="dz-tool-ask">
      <span className="dz-tool-ask-label">{words.approvalNeeded}</span>
      {reason ? <div className="dz-tool-reason">{reason}</div> : null}
      {settled || unseen.length === 0 ? null : (
        <div id={unseenId} className="dz-tool-ask-label">
          {unseen.join('. ')}
        </div>
      )}
      {settled ? (
        <strong role="status">{answer === 'refuse' ? words.refused : words.approved}</strong>
      ) : onDecision ? (
        <Buttons onEnter={(event) => questions.enter('', event)}>
          <Button
            {...answers}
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
            {...answers}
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
function Buttons({
  children,
  onEnter,
}: {
  children: ReactNode
  onEnter: (event: PointerEvent) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = box.current
    // React cleans up before it takes the element off the page, so the focus is still in it.
    return () => {
      if (!element?.contains(document.activeElement)) return
      const call = element.closest<HTMLElement>('.dz-tool')
      const line = call?.querySelector<HTMLElement>('.dz-fold-trigger')
      if (!line) call?.setAttribute('tabindex', '-1')
      ;(line ?? call)?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <div ref={box} className="dz-tool-buttons" onPointerEnter={onEnter}>
      {children}
    </div>
  )
}
