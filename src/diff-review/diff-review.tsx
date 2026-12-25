import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import '../code-block/code-block.css'
import type { Tone } from '../engine/wire'
import { Icon } from '../look/icon'
import { Status } from '../status'
import { exact, readable } from '../thinking/visible'
import { useQuestions } from '../tool-call/questions'
import { type DiffFile, type DiffPart, partsOf } from './diff'
import { PartView } from './part'
import './diff-review.css'

export type DiffDecision = 'accepted' | 'refused'
/** By the id of the part, as `partsOf` gives it. A part that is not in it is still open. */
export type DiffDecisions = Readonly<Record<string, DiffDecision>>

export interface DiffChoice {
  file: DiffFile
  /** One, or all that a button for the file or for everything decided. */
  parts: readonly DiffPart[]
  /** `null` takes the decision back. */
  decision: DiffDecision | null
}

export interface PartState {
  decision: DiffDecision | undefined
  saving: boolean
  failed: boolean
}

export interface DiffReviewLabels {
  accept: string
  refuse: string
  undo: string
  acceptFile: string
  refuseFile: string
  /** On the button for all parts that are still open. It says how many that are. */
  acceptRest: (parts: number) => string
  /** Beside it: the folded files that it would accept too. */
  inFolded: (paths: readonly string[]) => string
  accepted: string
  refused: string
  /** On a part that is another one than the reader saw a moment ago. */
  changed: string
  /** Of a part without a decision. Only read out. */
  open: string
  saving: string
  failed: string
  progress: (decided: number, all: number) => string
  result: (accepted: number, refused: number) => string
  files: (count: number) => string
  /** Names a part for screen readers. */
  part: (path: string, place: number, count: number) => string
  lines: (from: number, to: number) => string
  /** For a change that says nothing at all. */
  noLines: string
  size: (added: number, removed: number) => string
  moved: (was: string) => string
  copied: (from: string) => string
  /** With its mode when the diff has one, such as `100755` for a file that can be run. */
  newFile: (mode: string | undefined) => string
  deletedFile: string
  binaryFile: string
  mode: (from: string, to: string) => string
  /** In place of the lines, when the change takes all of them out. */
  emptied: string
  /** How many lines came without a sign, so that nobody knows what they stand for. */
  unsigned: (lines: number) => string
  /** For lines that all end with a carriage return. */
  windowsEnds: string
  /** For lines of which only some do. */
  mixedEnds: string
  /** After the last line of a file that ends without a line break. */
  noLineBreak: string
  keys: ReactNode
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const LABELS: DiffReviewLabels = {
  accept: 'Accept',
  refuse: 'Refuse',
  undo: 'Undo',
  acceptFile: 'Accept file',
  refuseFile: 'Refuse file',
  acceptRest: (parts) => (parts > 0 ? `Accept the rest (${parts})` : 'Accept the rest'),
  inFolded: (paths) => `Also in folded files: ${paths.join(', ')}`,
  accepted: 'Accepted',
  refused: 'Refused',
  changed: 'This has changed. Read it again',
  open: 'not decided',
  saving: 'Saving',
  failed: 'Not saved',
  progress: (decided, all) => `${decided} of ${all} decided`,
  result: (accepted, refused) => `${accepted} accepted, ${refused} refused`,
  files: (n) => count(n, 'file', 'files'),
  part: (path, place, all) => `${path}, part ${place} of ${all}`,
  lines: (from, to) => (from === to ? `Line ${from}` : `Lines ${from} to ${to}`),
  noLines: 'No lines to show',
  size: (added, removed) => `${added} added, ${removed} removed`,
  moved: (was) => `was ${was}`,
  copied: (from) => `copy of ${from}`,
  newFile: (mode) => (mode && mode !== '100644' ? `new file, mode ${mode}` : 'new file'),
  deletedFile: 'file deleted',
  binaryFile: 'not text, so its change cannot be shown',
  mode: (from, to) => `mode ${from} to ${to}`,
  emptied: 'nothing is left in the file',
  unsigned: (lines) => count(lines, 'line without a sign', 'lines without a sign'),
  windowsEnds: 'Windows line endings',
  mixedEnds: 'line endings differ',
  noLineBreak: 'no line break at the end',
  keys: 'Arrow keys go through the parts, A accepts, R refuses, U takes it back',
}

export interface DiffReviewProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className' | 'color'> {
  className?: string | undefined
  /** Names the changes. */
  label?: string | undefined
  /** What the agent changed, file by file. */
  files: readonly DiffFile[]
  /** What was decided so far. */
  decisions?: DiffDecisions | undefined
  defaultDecisions?: DiffDecisions | undefined
  onDecisionsChange?: ((decisions: DiffDecisions) => void) | undefined
  /**
   * Do it here, such as writing the file. If it returns a promise, the parts say that they are being
   * saved. If that fails, they are as they were before, and say so.
   */
  onDecide?: ((choice: DiffChoice) => unknown) | undefined
  /** Called when `onDecide` fails. Without it the error goes to the global error handler. */
  onDecideError?: ((error: unknown, choice: DiffChoice) => void) | undefined
  /** Shows the changes, and lets nobody decide. */
  disabled?: boolean | undefined
  empty?: ReactNode
  color?: Tone | undefined
  labels?: Partial<DiffReviewLabels> | undefined
}

interface Read {
  id: string
  file: DiffFile
  /** The places of its parts, by which the page knows them while their text still grows. */
  places: readonly string[]
  parts: readonly DiffPart[]
  added: number
  removed: number
}

type Decided = DiffDecision | null | undefined
const NONE: DiffDecisions = {}
const OPEN: PartState = { decision: undefined, saving: false, failed: false }
const STATES = new Map<string, PartState>()
/** The same object for the same state, so that parts which did not change are not drawn again. */
function stateOf(decision: DiffDecision | undefined, work: 'saving' | 'failed' | undefined) {
  if (!decision && !work) return OPEN
  const key = `${decision} ${work}`
  const known = STATES.get(key)
  if (known) return known
  const made = { decision, saving: work === 'saving', failed: work === 'failed' }
  STATES.set(key, made)
  return made
}

/** The changes of an agent, to accept or refuse in parts. */
export function DiffReview({
  className,
  label = 'Changes',
  files,
  decisions: given,
  defaultDecisions = NONE,
  onDecisionsChange,
  onDecide,
  onDecideError,
  disabled = false,
  empty = 'No changes',
  color,
  labels,
  onKeyDown,
  ...rest
}: DiffReviewProps) {
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])
  const root = useRef<HTMLElement>(null)
  const foldedId = useId()
  const [own, setOwn] = useState(defaultDecisions)
  const decisions = given ?? own
  const [work, setWork] = useState<Readonly<Record<string, 'saving' | 'failed'>>>({})
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [current, setCurrent] = useState<string>()
  const [news, setNews] = useState('')

  const read = useRead(files)
  const parts = useMemo(() => read.flatMap((file) => file.parts), [read])
  const seen = useMemo(
    () => read.flatMap(({ id, places }) => (folded.has(id) ? [] : places)),
    [read, folded],
  )
  const partIn = useMemo(
    () => new Map(read.flatMap(({ places, parts }) => parts.map((part, i) => [places[i], part]))),
    [read],
  )
  const stop = current !== undefined && seen.includes(current) ? current : seen[0]
  const questions = useQuestions()
  useLayoutEffect(() => {
    const ids = (parts: readonly DiffPart[]) => parts.map(({ id }) => id)
    questions.show([
      [REST, ids(parts)],
      ...read.map((file) => [fileQuestion(file.id), ids(file.parts)] as const),
      ...read.flatMap(({ places, parts }) =>
        places.map((place, i) => [place, [parts[i]?.id]] as const),
      ),
    ])
  }, [questions, read, parts])

  const tally = { accepted: 0, refused: 0 }
  for (const { id } of parts) {
    const decision = decisions[id]
    if (decision) tally[decision]++
  }
  const decided = tally.accepted + tally.refused
  const over = parts.length > 0 && decided === parts.length

  const latest = useRef({ decisions, read, words, onDecisionsChange, onDecide, onDecideError })
  latest.current = { decisions, read, words, onDecisionsChange, onDecide, onDecideError }
  /** The last try for each part. An older answer has nothing to say any more. */
  const tries = useRef(new Map<string, object>())
  useEffect(() => {
    const all = tries.current
    return () => all.clear()
  }, [])

  const write = useCallback((ids: readonly string[], wanted: (id: string) => Decided) => {
    const next: Record<string, DiffDecision> = { ...latest.current.decisions }
    for (const id of ids) {
      const decision = wanted(id)
      if (decision) next[id] = decision
      else delete next[id]
    }
    // Two of them can come before the next render, and the second must know of the first.
    latest.current.decisions = next
    setOwn(next)
    latest.current.onDecisionsChange?.(next)
  }, [])

  const decide = useCallback(
    async (ids: readonly string[], decision: DiffDecision | null) => {
      const wanted = new Set(ids)
      const { read, onDecide, onDecideError } = latest.current
      const before = latest.current.decisions
      write(ids, () => decision)
      const { decisions, words } = latest.current
      const all = read.flatMap(({ parts }) => parts)
      const count = all.filter(({ id }) => decisions[id]).length
      setNews(`${decision ? words[decision] : words.open}. ${words.progress(count, all.length)}`)
      setWork((work) => without(work, wanted))
      const mine = {}
      for (const id of ids) tries.current.set(id, mine)
      if (!onDecide) return
      await Promise.all(
        read.map(async ({ file, parts: all }) => {
          const parts = all.filter(({ id }) => wanted.has(id))
          if (parts.length === 0) return
          const choice = { file, parts, decision }
          const still = () => parts.filter(({ id }) => tries.current.get(id) === mine)
          try {
            const answer = onDecide(choice)
            if (!isThenable(answer)) return
            setWork((work) => ({
              ...work,
              ...Object.fromEntries(parts.map(({ id }) => [id, 'saving' as const])),
            }))
            await answer
            const done = new Set(still().map(({ id }) => id))
            if (done.size > 0) setWork((work) => without(work, done))
          } catch (error) {
            if (onDecideError) onDecideError(error, choice)
            else reportError(error)
            const lost = still().map(({ id }) => id)
            if (lost.length === 0) return
            write(lost, (id) => before[id])
            setWork((work) => ({
              ...work,
              ...Object.fromEntries(lost.map((id) => [id, 'failed' as const])),
            }))
            setNews(latest.current.words.failed)
          }
        }),
      )
    },
    [write],
  )

  const focus = useCallback((place: string | undefined, scroll: boolean) => {
    if (place === undefined) return
    setCurrent(place)
    for (const part of root.current?.querySelectorAll<HTMLElement>('[data-part]') ?? []) {
      if (part.dataset.part !== place) continue
      part.focus({ preventScroll: true })
      if (scroll) part.scrollIntoView({ block: 'nearest' })
    }
  }, [])

  const decideOne = useCallback(
    (
      place: string,
      id: string,
      decision: DiffDecision | null,
      event: MouseEvent | KeyboardEvent,
    ) => {
      if (!questions.counts(place, event)) return
      // The button that was pressed goes, and its part keeps the focus where it is.
      focus(place, false)
      void decide([id], decision)
    },
    [decide, focus, questions],
  )
  const enter = useCallback(
    (place: string, event: PointerEvent) => questions.enter(place, event),
    [questions],
  )

  const press = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target instanceof HTMLElement ? event.target : null
    // A button that is held down would be pressed again and again.
    if (event.repeat && event.key === 'Enter' && target?.closest('.dz-button')) {
      event.preventDefault()
      return
    }
    const part = target?.closest<HTMLElement>('[data-part]')
    const place = part?.dataset.part ?? ''
    const at = seen.indexOf(place)
    const id = partIn.get(place)?.id
    if (!part || at < 0 || id === undefined) return
    const key = event.key.toLowerCase()
    const go = (index: number) => {
      event.preventDefault()
      focus(seen[Math.min(seen.length - 1, Math.max(0, index))], true)
    }
    const choose = (decision: DiffDecision) => {
      if (disabled || work[id] === 'saving') return
      event.preventDefault()
      // The same answer again would make a page do it again.
      if (decisions[id] === decision || !questions.counts(place, event)) return
      void decide([id], decision)
      const next = seen.slice(at + 1).find((one) => !decisions[partIn.get(one)?.id ?? ''])
      focus(next ?? place, next !== undefined)
    }
    switch (key) {
      case 'arrowdown':
      case 'j':
        // The rest of a long part comes first, by the scrolling of the browser.
        if (key === 'j' || !isCut(part, 'bottom')) go(at + 1)
        break
      case 'arrowup':
      case 'k':
        if (key === 'k' || !isCut(part, 'top')) go(at - 1)
        break
      case 'home':
        go(0)
        break
      case 'end':
        go(seen.length - 1)
        break
      case 'a':
        choose('accepted')
        break
      case 'r':
        choose('refused')
        break
      case 'u':
        if (disabled || !decisions[id] || work[id] === 'saving') return
        event.preventDefault()
        decideOne(place, id, null, event)
    }
  }

  const openOf = (list: readonly DiffPart[]) =>
    list.filter(({ id }) => !decisions[id] && work[id] !== 'saving').map(({ id }) => id)
  const undecided = openOf(parts)
  const outOfSight = read
    .filter((file) => folded.has(file.id) && openOf(file.parts).length > 0)
    .map(({ file }) => exact(file.path))

  return (
    <section
      aria-label={label}
      {...rest}
      ref={root}
      className={className ? `dz-review ${className}` : 'dz-review'}
      onKeyDown={press}
      onFocus={(event) => {
        rest.onFocus?.(event)
        const part = event.target.closest<HTMLElement>('[data-part]')
        if (part) setCurrent(part.dataset.part)
      }}
    >
      <div className="dz-review-head">
        <span className="dz-review-label">{readable(label)}</span>
        {parts.length > 0 ? (
          <>
            <span className="dz-review-quiet">{words.files(read.length)}</span>
            <Status className="dz-review-quiet" signal={over ? 'done' : 'idle'} color={color}>
              {over
                ? words.result(tally.accepted, tally.refused)
                : words.progress(decided, parts.length)}
            </Status>
          </>
        ) : null}
        {disabled || parts.length === 0 ? null : (
          <Button
            className="dz-review-rest"
            variant="quiet"
            size="small"
            disabled={undecided.length === 0}
            focusableWhenDisabled
            aria-describedby={outOfSight.length > 0 ? foldedId : undefined}
            onPointerEnter={(event) => enter(REST, event)}
            onClick={(event) => {
              if (questions.counts(REST, event)) void decide(undecided, 'accepted')
            }}
          >
            {words.acceptRest(undecided.length)}
          </Button>
        )}
        {disabled || outOfSight.length === 0 ? null : (
          <span id={foldedId} className="dz-review-quiet dz-review-folded">
            {words.inFolded(outOfSight)}
          </span>
        )}
      </div>
      {disabled || parts.length < 2 ? null : <p className="dz-review-keys">{words.keys}</p>}
      {read.length === 0 ? <p className="dz-review-empty">{empty}</p> : null}
      {read.map(({ id, file, places, parts, added, removed }) => {
        const path = exact(file.path)
        const isFolded = folded.has(id)
        const open = openOf(parts)
        const mine = (stop !== undefined && places.includes(stop)) || isFolded
        return (
          <section key={id} className="dz-review-file" aria-label={path}>
            <div className="dz-review-name">
              <button
                type="button"
                className="dz-review-fold"
                aria-expanded={!isFolded}
                onClick={() =>
                  setFolded((before) => {
                    const next = new Set(before)
                    if (!next.delete(id)) next.add(id)
                    return next
                  })
                }
              >
                <Icon name={isFolded ? 'right' : 'down'} />
                <bdi dir="ltr" className="dz-review-path">
                  {path}
                </bdi>
              </button>
              <span className="dz-review-size">
                <span className="dz-hidden">{words.size(added, removed)}</span>
                <ins aria-hidden="true">+{added}</ins> <del aria-hidden="true">−{removed}</del>
                {file.was ? <span> {words.moved(exact(file.was))}</span> : null}
              </span>
              {disabled || parts.length < 2 ? null : (
                <span
                  className="dz-review-acts"
                  onPointerEnter={(event) => enter(fileQuestion(id), event)}
                >
                  {(['accepted', 'refused'] as const).map((decision) => (
                    <Button
                      key={decision}
                      variant="quiet"
                      size="small"
                      tabIndex={mine ? 0 : -1}
                      disabled={open.length === 0}
                      focusableWhenDisabled
                      aria-label={`${decision === 'accepted' ? words.acceptFile : words.refuseFile}: ${path}`}
                      onClick={(event) => {
                        if (questions.counts(fileQuestion(id), event)) void decide(open, decision)
                      }}
                    >
                      {decision === 'accepted' ? words.acceptFile : words.refuseFile}
                    </Button>
                  ))}
                </span>
              )}
            </div>
            {isFolded
              ? null
              : parts.map((part, i) => (
                  <PartView
                    // Not its id, which is another one with every line that comes.
                    key={places[i]}
                    part={part}
                    at={places[i] ?? ''}
                    path={path}
                    place={i + 1}
                    count={parts.length}
                    language={file.language}
                    state={stateOf(decisions[part.id], work[part.id])}
                    current={places[i] === stop}
                    disabled={disabled}
                    color={color}
                    words={words}
                    decide={decideOne}
                    enter={enter}
                    tell={setNews}
                  />
                ))}
          </section>
        )
      })}
      <span role="status" className="dz-hidden">
        {news}
      </span>
    </section>
  )
}

const REST = 'rest'
const fileQuestion = (id: string) => `file ${id}`

/** Reads a file again only when its change is another one, as while an agent still writes. */
function useRead(files: readonly DiffFile[]): readonly Read[] {
  const known = useRef<ReadonlyMap<string, Read>>(new Map())
  return useMemo(() => {
    const next = new Map<string, Read>()
    const times = new Map<string, number>()
    for (const file of files) {
      // An agent can change the same file twice, and each change needs its own answer.
      const name = file.id ?? file.path
      let id = name
      let time = times.get(name) ?? 1
      while (next.has(id)) id = `${name} ${++time}`
      times.set(name, time)
      const before = known.current.get(id)
      if (
        before &&
        before.file.diff === file.diff &&
        before.file.path === file.path &&
        before.file.was === file.was
      ) {
        next.set(id, { ...before, file })
        continue
      }
      const parts = partsOf({ ...file, id })
      const sum = (key: 'added' | 'removed') => parts.reduce((n, part) => n + part[key], 0)
      const places = parts.map((_, i) => `${i} ${id}`)
      next.set(id, { id, file, places, parts, added: sum('added'), removed: sum('removed') })
    }
    known.current = next
    return [...next.values()]
  }, [files])
}

function without<Value>(record: Readonly<Record<string, Value>>, ids: ReadonlySet<string>) {
  const left = Object.entries(record).filter(([id]) => !ids.has(id))
  return left.length === Object.keys(record).length ? record : Object.fromEntries(left)
}

/** Whether more of it is out of sight on that side. */
function isCut(part: HTMLElement, side: 'top' | 'bottom'): boolean {
  let view: HTMLElement | null = part.parentElement
  while (view && !/auto|scroll/.test(getComputedStyle(view).overflowY)) view = view.parentElement
  const own = part.getBoundingClientRect()
  const box = view?.getBoundingClientRect()
  return side === 'bottom'
    ? own.bottom > Math.min(innerHeight, box?.bottom ?? innerHeight) + 1
    : own.top < Math.max(0, box?.top ?? 0) - 1
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'
