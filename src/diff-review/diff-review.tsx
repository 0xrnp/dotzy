import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import '../code-block/code-block.css'
import type { Tone } from '../engine/wire'
import { Icon } from '../look/icon'
import { Status } from '../status'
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
  acceptRest: string
  accepted: string
  refused: string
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
  /** For a file that only moved, or that is not text. */
  noLines: string
  size: (added: number, removed: number) => string
  moved: (was: string) => string
  keys: ReactNode
}

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const LABELS: DiffReviewLabels = {
  accept: 'Accept',
  refuse: 'Refuse',
  undo: 'Undo',
  acceptFile: 'Accept file',
  refuseFile: 'Refuse file',
  acceptRest: 'Accept the rest',
  accepted: 'Accepted',
  refused: 'Refused',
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
  const [own, setOwn] = useState(defaultDecisions)
  const decisions = given ?? own
  const [work, setWork] = useState<Readonly<Record<string, 'saving' | 'failed'>>>({})
  const [folded, setFolded] = useState<ReadonlySet<string>>(new Set())
  const [current, setCurrent] = useState<string>()
  const [news, setNews] = useState('')

  const read = useRead(files)
  const parts = useMemo(() => read.flatMap((file) => file.parts), [read])
  const seen = useMemo(
    () => read.flatMap((file) => (folded.has(file.id) ? [] : file.parts)),
    [read, folded],
  )
  const stop = seen.some(({ id }) => id === current) ? current : seen[0]?.id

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

  const focus = useCallback((id: string | undefined, scroll: boolean) => {
    if (id === undefined) return
    setCurrent(id)
    for (const part of root.current?.querySelectorAll<HTMLElement>('[data-part]') ?? []) {
      if (part.dataset.part !== id) continue
      part.focus({ preventScroll: true })
      if (scroll) part.scrollIntoView({ block: 'nearest' })
    }
  }, [])

  const decideOne = useCallback(
    (id: string, decision: DiffDecision | null) => {
      // The button that was pressed goes, and its part keeps the focus where it is.
      focus(id, false)
      void decide([id], decision)
    },
    [decide, focus],
  )

  const press = (event: KeyboardEvent<HTMLElement>) => {
    onKeyDown?.(event)
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    const target = event.target instanceof HTMLElement ? event.target : null
    const part = target?.closest<HTMLElement>('[data-part]')
    const id = part?.dataset.part
    const at = seen.findIndex((one) => one.id === id)
    if (!part || at < 0) return
    const key = event.key.toLowerCase()
    const go = (index: number) => {
      event.preventDefault()
      focus(seen[Math.min(seen.length - 1, Math.max(0, index))]?.id, true)
    }
    const choose = (decision: DiffDecision) => {
      if (disabled || work[id ?? ''] === 'saving') return
      event.preventDefault()
      void decide([id ?? ''], decision)
      const next = seen.slice(at + 1).find((one) => !decisions[one.id])
      focus(next?.id ?? id, next !== undefined)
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
        if (disabled || !decisions[id ?? ''] || work[id ?? ''] === 'saving') return
        event.preventDefault()
        decideOne(id ?? '', null)
    }
  }

  const openOf = (list: readonly DiffPart[]) =>
    list.filter(({ id }) => !decisions[id] && work[id] !== 'saving').map(({ id }) => id)
  const undecided = openOf(parts)

  return (
    <section
      aria-label={label}
      {...rest}
      ref={root}
      className={className ? `dw-review ${className}` : 'dw-review'}
      onKeyDown={press}
      onFocus={(event) => {
        rest.onFocus?.(event)
        const part = event.target.closest<HTMLElement>('[data-part]')
        if (part) setCurrent(part.dataset.part)
      }}
    >
      <div className="dw-review-head">
        <span className="dw-review-label">{label}</span>
        {parts.length > 0 ? (
          <>
            <span className="dw-review-quiet">{words.files(read.length)}</span>
            <Status className="dw-review-quiet" signal={over ? 'done' : 'idle'} color={color}>
              {over
                ? words.result(tally.accepted, tally.refused)
                : words.progress(decided, parts.length)}
            </Status>
          </>
        ) : null}
        {disabled || parts.length === 0 ? null : (
          <Button
            className="dw-review-rest"
            variant="quiet"
            size="small"
            disabled={undecided.length === 0}
            focusableWhenDisabled
            onClick={() => void decide(undecided, 'accepted')}
          >
            {words.acceptRest}
          </Button>
        )}
      </div>
      {disabled || parts.length < 2 ? null : <p className="dw-review-keys">{words.keys}</p>}
      {read.length === 0 ? <p className="dw-review-empty">{empty}</p> : null}
      {read.map(({ id, file, parts, added, removed }) => {
        const isFolded = folded.has(id)
        const open = openOf(parts)
        const mine = parts.some((part) => part.id === stop) || isFolded
        return (
          <section key={id} className="dw-review-file" aria-label={file.path}>
            <div className="dw-review-name">
              <button
                type="button"
                className="dw-review-fold"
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
                <span className="dw-review-path">{file.path}</span>
              </button>
              <span className="dw-review-size">
                <span className="dw-hidden">{words.size(added, removed)}</span>
                <ins aria-hidden="true">+{added}</ins> <del aria-hidden="true">−{removed}</del>
                {file.was ? <span> {words.moved(file.was)}</span> : null}
              </span>
              {disabled || parts.length < 2 ? null : (
                <span className="dw-review-acts">
                  {(['accepted', 'refused'] as const).map((decision) => (
                    <Button
                      key={decision}
                      variant="quiet"
                      size="small"
                      tabIndex={mine ? 0 : -1}
                      disabled={open.length === 0}
                      focusableWhenDisabled
                      aria-label={`${decision === 'accepted' ? words.acceptFile : words.refuseFile}: ${file.path}`}
                      onClick={() => void decide(open, decision)}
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
                    key={part.id}
                    part={part}
                    path={file.path}
                    place={i + 1}
                    count={parts.length}
                    language={file.language}
                    state={stateOf(decisions[part.id], work[part.id])}
                    current={part.id === stop}
                    disabled={disabled}
                    color={color}
                    words={words}
                    decide={decideOne}
                  />
                ))}
          </section>
        )
      })}
      <span role="status" className="dw-hidden">
        {news}
      </span>
    </section>
  )
}

/** Reads a file again only when its change is another one, as while an agent still writes. */
function useRead(files: readonly DiffFile[]): readonly Read[] {
  const known = useRef<ReadonlyMap<string, Read>>(new Map())
  return useMemo(() => {
    const next = new Map<string, Read>()
    for (const file of files) {
      const id = file.id ?? file.path
      const before = known.current.get(id)
      if (before && before.file.diff === file.diff && before.file.path === file.path) {
        next.set(id, { ...before, file })
        continue
      }
      const parts = partsOf(file)
      const sum = (key: 'added' | 'removed') => parts.reduce((n, part) => n + part[key], 0)
      next.set(id, { id, file, parts, added: sum('added'), removed: sum('removed') })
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
