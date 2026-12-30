import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Avatar } from '../avatar'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import type { MentionLabels, MentionSource } from '../mention-field'
import { Menu, type MenuEntry } from '../menu'
import type { PromptInputLabels } from '../prompt-input'
import { Skeleton } from '../skeleton'
import { namesOf } from '../sortable-list/arrange'
import { Wire } from '../wire'
import { allOf, type CommentReply, readDate, type ThreadComment, useNews } from './comments'
import { type CommentDraft, Composer } from './composer'
import './comment-thread.css'

export interface CommentThreadLabels {
  /** Names the field to write in, and stands in it. */
  write: string
  reply: string
  /** Names the button and the field of a reply. */
  replyTo: (author: string) => string
  /** Names the list of replies. */
  repliesTo: (author: string) => string
  cancel: string
  /** Names the button of a menu. */
  actions: (author: string) => string
  edited: string
  retry: string
  empty: string
  count: (comments: number, written: string) => string
  resolve: string
  resolving: string
  /** Also said beside the name of a thread that is resolved by nobody known. */
  resolved: string
  resolvedBy: (person: string) => string
  reopen: string
  reopening: string
  reopened: string
  /** When `onResolvedChange` rejects. */
  notSaved: string
  /** Read out when a comment arrives. `text` is empty if it is not plain text. */
  arrived: (author: string, text: string) => string
  arrivedMany: (comments: number, written: string) => string
}

const LABELS: CommentThreadLabels = {
  write: 'Write a comment',
  reply: 'Reply',
  replyTo: (author) => `Reply to ${author}`,
  repliesTo: (author) => `Replies to ${author}`,
  cancel: 'Cancel',
  actions: (author) => `Actions for the comment by ${author}`,
  edited: 'edited',
  retry: 'Try again',
  empty: 'No comments yet',
  count: (comments, written) => (comments === 1 ? '1 comment' : `${written} comments`),
  resolve: 'Resolve',
  resolving: 'Resolving',
  resolved: 'Resolved',
  resolvedBy: (person) => `Resolved by ${person}`,
  reopen: 'Open again',
  reopening: 'Opening',
  reopened: 'Opened',
  notSaved: 'Not saved',
  arrived: (author, text) => (text ? `${author}: ${text}` : `New comment by ${author}`),
  arrivedMany: (_, written) => `${written} new comments`,
}
const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  busy: 'sending',
  strained: 'still trying',
  failed: 'not sent',
  down: 'not sent',
}

export interface CommentThreadProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className' | 'aria-label'> {
  className?: string | undefined
  /** What it is about. Shown above it. */
  label: ReactNode
  /** Oldest first, each with its replies. */
  comments: readonly ThreadComment[]
  /**
   * Sends a comment, or a reply when there is a `replyTo`. Return a promise that settles once it is
   * accepted: the text stays until then, and stays to be sent again if it rejects. Add the comment
   * to `comments` yourself. Without this there is no field, and the thread can only be read.
   */
  onSend?: ((draft: CommentDraft) => unknown) | undefined
  /** Called when `onSend` rejects, after the writer has been told. */
  onSendError?: ((error: unknown) => void) | undefined
  /** Adds a button to comments whose `signal` is `failed` or `down`. */
  onRetry?: ((comment: CommentReply) => void) | undefined
  /** The menu of a comment, such as to edit or delete it. No menu for an empty list. */
  rowActions?: ((comment: CommentReply) => readonly MenuEntry[]) | undefined
  /** Who can be mentioned, as in a `MentionField`. */
  mentionSources?: readonly MentionSource[] | undefined
  /** A resolved thread folds to its name, and can be opened to be read. */
  resolved?: boolean | undefined
  defaultResolved?: boolean | undefined
  /** Who resolved it, if known. */
  resolvedBy?: string | undefined
  /**
   * Adds a button that resolves the thread or opens it again. Return a promise, and the button works
   * until that settles. If it rejects, the thread stays as it was.
   */
  onResolvedChange?: ((resolved: boolean) => unknown) | undefined
  /** Called when `onResolvedChange` rejects. Without it the error goes to the global error handler. */
  onResolvedChangeError?: ((error: unknown) => void) | undefined
  /** The comments are on their way. Those that come with it are not read out as new. */
  loading?: boolean | undefined
  /** How dates are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  labels?: Partial<CommentThreadLabels> | undefined
  signalLabels?: Partial<Record<Signal, string>> | undefined
  /** Words of the field to write in. */
  inputLabels?: Partial<PromptInputLabels> | undefined
  mentionLabels?: Partial<MentionLabels> | undefined
}

const NOBODY: readonly MentionSource[] = []
const RAIL = { taper: false, swell: 0 } as const
const BRANCH = { taper: false, swell: 0, gap: 3, sag: 4 } as const
const STATE = { taper: false, swell: 0.5, sag: 5, gap: 7, every: 70 } as const
/** Longer ones are read out only in part. The rest can be read where it is. */
const SPOKEN = 200

const spoken = ({ text }: CommentReply) => {
  if (typeof text !== 'string') return ''
  const letters = [...text]
  return letters.length > SPOKEN ? `${letters.slice(0, SPOKEN).join('')}…` : text
}

/** Comments beside a document, a design or a row of data, with replies one level deep. */
export function CommentThread({
  className,
  label,
  comments,
  onSend,
  onSendError,
  onRetry,
  rowActions,
  mentionSources = NOBODY,
  resolved: given,
  defaultResolved = false,
  resolvedBy,
  onResolvedChange,
  onResolvedChangeError,
  loading = false,
  locale,
  labels,
  signalLabels,
  inputLabels,
  mentionLabels,
  onFocus,
  onBlur,
  ...rest
}: CommentThreadProps) {
  const words = { ...LABELS, ...labels }
  const states = { ...SIGNAL_LABELS, ...signalLabels }
  const language = useLocale(locale)
  const live = useLive()
  const id = useId()
  const [held, setHeld] = useState(defaultResolved)
  const resolved = given ?? held
  /** A resolved thread that is open to be read. */
  const [reading, setReading] = useState(false)
  const [before, setBefore] = useState(resolved)
  if (before !== resolved) {
    setBefore(resolved)
    setReading(false)
  }
  const shown = !resolved || reading
  // What was written stays while the thread is folded. One that never was open has nothing to keep.
  const [opened, setOpened] = useState(shown)
  if (shown && !opened) setOpened(true)
  /** The comments with a field for a reply. */
  const [replying, setReplying] = useState<ReadonlySet<string>>(new Set())

  const root = useRef<HTMLElement>(null)
  const body = useRef<HTMLDivElement>(null)
  /** The comment that has the focus. */
  const place = useRef<string | null>(null)
  const goal = useRef<string | null>(null)
  /** A comment was just sent again, and its button may go. */
  const again = useRef(false)

  const written = useMemo(() => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(language, { dateStyle: 'medium', ...options })
    return {
      day: format({}),
      // The zone of a server would be wrong for almost everyone.
      time: format({ timeStyle: 'short', ...(live ? {} : { timeZone: 'UTC' }) }),
      number: new Intl.NumberFormat(language),
    }
  }, [language, live])

  const all = allOf(comments)
  const news = useNews(comments, loading)
  const [arrival] = news.arrived

  useLayoutEffect(() => {
    if (shown || !body.current?.contains(document.activeElement)) return
    root.current?.querySelector<HTMLElement>('.dz-thread-fold')?.focus()
  }, [shown])
  useEffect(() => {
    if (goal.current !== null) {
      const name = goal.current
      goal.current = null
      for (const button of root.current?.querySelectorAll<HTMLElement>('[data-reply]') ?? [])
        if (button.dataset.reply === name) button.focus()
    }
    // A comment that is deleted takes its menu with it, and the focus would be nowhere.
    const lost = !document.activeElement || document.activeElement === document.body
    // So does one that is sent again with its button.
    if (again.current) {
      again.current = false
      if (lost) root.current?.focus()
    }
    if (place.current === null || all.some((one) => one.id === place.current)) return
    place.current = null
    if (lost) root.current?.focus()
  })

  const replyBox = (name: string) => document.getElementById(`${id}reply${name}`)
  const setOpenReply = (name: string, open: boolean) => {
    setReplying((now) => {
      const next = new Set(now)
      if (open) next.add(name)
      else next.delete(name)
      return next
    })
    if (!open && replyBox(name)?.contains(document.activeElement)) goal.current = name
  }

  const composer = (name: string, replyTo?: string) =>
    onSend ? (
      <Composer
        label={name}
        placeholder={name}
        replyTo={replyTo}
        onSend={onSend}
        onSendError={onSendError}
        onClose={replyTo === undefined ? undefined : () => setOpenReply(replyTo, false)}
        cancelLabel={words.cancel}
        sources={mentionSources}
        labels={inputLabels}
        mentionLabels={mentionLabels}
      />
    ) : null

  const content = (comment: CommentReply, size: number, canReply: boolean) => {
    const { author, text, signal } = comment
    const date = readDate(comment.date)
    const actions = rowActions?.(comment) ?? []
    const state = signal && states[signal]
    const failed = signal === 'failed' || signal === 'down'
    return (
      <div className="dz-thread-body">
        <div className="dz-thread-by" style={{ minHeight: size }}>
          <div className="dz-thread-who">
            {' '}
            <bdi className="dz-thread-author">{author}</bdi>
            {date ? (
              // Servers and browsers know different versions of the languages, and write other spaces.
              <time dateTime={date.machine} suppressHydrationWarning>
                {(date.wholeDay ? written.day : written.time).format(date.at)}
              </time>
            ) : null}
            {comment.edited ? <span>{words.edited}</span> : null}
          </div>{' '}
          {actions.length > 0 ? (
            <Menu
              align="end"
              items={actions}
              trigger={
                <button type="button" className="dz-thread-more" aria-label={words.actions(author)}>
                  <Icon name="more" />
                </button>
              }
            />
          ) : null}
        </div>
        {/* Arabic in an English page begins on its own side. */}
        <div
          className="dz-thread-text"
          data-plain={typeof text === 'string' || undefined}
          dir="auto"
        >
          {text}
        </div>
        {signal ? (
          <div className="dz-thread-state" data-failed={failed || undefined}>
            <Wire className="dz-thread-state-wire" signal={signal} options={STATE} />
            <span>{state}</span>
            {failed && onRetry ? (
              <Button
                variant="quiet"
                size="small"
                onClick={() => {
                  again.current = true
                  onRetry(comment)
                }}
              >
                {words.retry}
              </Button>
            ) : null}
          </div>
        ) : null}
        {canReply ? (
          <Button
            variant="quiet"
            size="small"
            data-reply={comment.id}
            aria-label={words.replyTo(author)}
            aria-expanded={replying.has(comment.id)}
            onClick={() => {
              if (replying.has(comment.id)) replyBox(comment.id)?.querySelector('textarea')?.focus()
              else setOpenReply(comment.id, true)
            }}
          >
            {words.reply}
          </Button>
        ) : null}
      </div>
    )
  }

  const face = ({ author, avatar }: CommentReply, size: number) => (
    <Avatar name={author} src={avatar} size={size} aria-hidden="true" />
  )
  const rail: Signal = resolved ? 'done' : 'idle'
  const joint = (signal: Signal) => (
    <>
      <span className="dz-thread-trunk" aria-hidden="true">
        <Wire className="dz-thread-rail" signal={rail} options={RAIL} />
      </span>
      <Wire className="dz-thread-branch" signal={signal} options={BRANCH} />
    </>
  )

  const names = namesOf(comments, (one) => one.id)
  const list = comments.map((comment, i) => {
    const { replies = [] } = comment
    const canReply = Boolean(onSend) && !resolved && !comment.signal
    const answers = Boolean(onSend) && replying.has(comment.id)
    const goesOn = answers && !resolved
    const inside = namesOf(replies, (one) => one.id)
    return (
      <li key={names[i]} data-comment={comment.id}>
        <div className="dz-thread-comment">
          <div className="dz-thread-side">
            {face(comment, 32)}
            {replies.length > 0 || goesOn ? (
              <span className="dz-thread-stem" aria-hidden="true">
                <Wire className="dz-thread-rail" signal={rail} options={RAIL} />
              </span>
            ) : null}
          </div>
          {content(comment, 32, canReply)}
        </div>
        {replies.length > 0 ? (
          <ol
            className="dz-thread-replies"
            aria-label={words.repliesTo(comment.author)}
            data-more={goesOn || undefined}
          >
            {replies.map((reply, at) => (
              <li key={inside[at]} data-comment={reply.id}>
                {joint(reply.signal ?? rail)}
                {face(reply, 24)}
                {content(reply, 24, false)}
              </li>
            ))}
          </ol>
        ) : null}
        {answers ? (
          <div
            className="dz-thread-replies"
            id={`${id}reply${comment.id}`}
            // What was written comes back when the thread is opened again.
            hidden={resolved}
          >
            <div>
              {joint('open')}
              {composer(words.replyTo(comment.author), comment.id)}
            </div>
          </div>
        ) : null}
      </li>
    )
  })

  const total = words.count(all.length, written.number.format(all.length))
  const labelId = `${id}label`
  return (
    <section
      {...rest}
      ref={root}
      tabIndex={-1}
      className={className ? `dz-thread ${className}` : 'dz-thread'}
      data-resolved={resolved || undefined}
      aria-labelledby={labelId}
      aria-busy={loading || undefined}
      onFocus={(event) => {
        onFocus?.(event)
        // The focus in the menu of a comment comes here too, though the menu stands elsewhere.
        const { target } = event
        if (!root.current?.contains(target)) return
        const row = target.closest<HTMLElement>('[data-comment]')
        place.current = row?.dataset.comment ?? null
      }}
      onBlur={(event) => {
        onBlur?.(event)
        if (!event.relatedTarget && event.target.isConnected) place.current = null
      }}
    >
      <div className="dz-thread-head">
        {resolved ? (
          <button
            type="button"
            className="dz-thread-fold"
            aria-expanded={shown}
            aria-controls={opened ? `${id}body` : undefined}
            onClick={() => setReading(!reading)}
          >
            <span className="dz-thread-told">
              {' '}
              <span id={labelId} className="dz-thread-label">
                {label}
              </span>
              <span suppressHydrationWarning>
                {resolvedBy ? words.resolvedBy(resolvedBy) : words.resolved}, {total}
              </span>
            </span>{' '}
            <Icon name="down" />
          </button>
        ) : (
          <span id={labelId} className="dz-thread-label">
            {label}
          </span>
        )}
        {onResolvedChange ? (
          <Button
            variant="quiet"
            size="small"
            run={async () => {
              await onResolvedChange(!resolved)
              setHeld(!resolved)
            }}
            busyLabel={resolved ? words.reopening : words.resolving}
            // By then it is the other way round.
            doneLabel={resolved ? words.resolved : words.reopened}
            failedLabel={words.notSaved}
            onRunError={onResolvedChangeError}
          >
            {resolved ? words.reopen : words.resolve}
          </Button>
        ) : null}
      </div>
      <Wire className="dz-thread-wire" signal={rail} options={STATE} />
      {opened ? (
        <div ref={body} id={`${id}body`} hidden={!shown}>
          {comments.length > 0 ? (
            <ol className="dz-thread-list" aria-labelledby={labelId}>
              {list}
            </ol>
          ) : loading ? (
            <Skeleton lines={3} />
          ) : (
            <p className="dz-thread-empty">{words.empty}</p>
          )}
          <div hidden={resolved}>{composer(words.write)}</div>
        </div>
      ) : null}
      <span role="status" className="dz-hidden">
        {news.times > 0 ? (
          <span key={news.times}>
            {news.failed ? `${states.failed} ` : ''}
            {arrival && news.arrived.length === 1
              ? words.arrived(arrival.author, spoken(arrival))
              : news.arrived.length > 1
                ? words.arrivedMany(news.arrived.length, written.number.format(news.arrived.length))
                : ''}
          </span>
        ) : null}
      </span>
    </section>
  )
}
