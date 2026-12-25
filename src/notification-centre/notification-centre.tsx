import { Popover } from '@base-ui/react/popover'
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useBurst } from '../burst'
import { Button } from '../button'
import { Empty } from '../empty'
import type { Signal } from '../engine/signal'
import { dayNumber } from '../event-calendar/days'
import { plainLink, type RenderLink } from '../link/link'
import { Mark } from '../look/dots'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { Skeleton } from '../skeleton'
import { namesOf } from '../sortable-list/arrange'
import { SegmentedControl } from '../toggle'
import { Wire } from '../wire'
import { byDay, type CentreNotification, type Dated, dated, dayWriter } from './days'
import './notification-centre.css'

export interface NotificationFilter {
  /** Shows the notifications of this `kind`. */
  value: string
  label: string
}

export interface NotificationCentreLabels {
  /** Names the bell. */
  bell: (unread: number) => string
  /** Heads the list, and names it. */
  title: string
  all: string
  unread: string
  markAll: string
  markRead: string
  markUnread: string
  more: string
  moreBusy: string
  moreDone: string
  moreFailed: string
  /** When `onReadChange` rejects. */
  notSaved: string
  retry: string
  loading: string
  empty: string
  emptyFiltered: string
  undated: string
  /** Read out when new ones arrive. */
  arrived: (count: number) => string
}

const LABELS: NotificationCentreLabels = {
  bell: (unread) => (unread === 0 ? 'Notifications' : `Notifications, ${unread} unread`),
  title: 'Notifications',
  all: 'All',
  unread: 'Unread',
  markAll: 'Mark all as read',
  markRead: 'Mark as read',
  markUnread: 'Mark as unread',
  more: 'Show older ones',
  moreBusy: 'Loading',
  moreDone: 'Loaded',
  moreFailed: 'Not loaded, try again',
  notSaved: 'Not saved, so it is as before',
  retry: 'Try again',
  loading: 'Loading notifications',
  empty: 'Nothing has happened yet',
  emptyFiltered: 'Nothing here',
  undated: 'Without a date',
  arrived: (count) => (count === 1 ? 'New notification' : `${count} new notifications`),
}

export interface NotificationCentreProps
  extends Omit<ComponentProps<typeof Popover.Popup>, 'className' | 'title' | 'children'> {
  className?: string | undefined
  /** In any order. The newest comes first. */
  items: readonly CentreNotification[]
  /**
   * Called with the ids that are read now, or unread again. Save it here. If it returns a promise
   * that rejects, they go back to what they were.
   */
  onReadChange?: ((ids: string[], read: boolean) => unknown) | undefined
  /** Called when one is pressed that leads nowhere by itself. */
  onItemPress?: ((item: CentreNotification) => void) | undefined
  /** Choices beside "all" and "unread", by the `kind` of the notifications. */
  filters?: readonly NotificationFilter[] | undefined
  /** Fetches older ones. Return a promise, and its button works until that settles. */
  onLoadMore?: (() => unknown) | undefined
  /** There are older ones to fetch. */
  hasMore?: boolean | undefined
  loading?: boolean | undefined
  error?: ReactNode
  /** Called by the button beside an error. Return a promise, and it works until that settles. */
  onRetry?: (() => unknown) | undefined
  /** Reads new ones out, once. Turn it off if a toast says the same. */
  announce?: boolean | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  align?: 'start' | 'center' | 'end' | undefined
  locale?: string | undefined
  renderLink?: RenderLink | undefined
  labels?: Partial<NotificationCentreLabels> | undefined
  /** Read before the title, for people who cannot see the colour. */
  signalLabels?: Partial<Record<Signal, string>> | undefined
}

const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  failed: 'Failed',
  down: 'Failed',
  strained: 'Warning',
}
const BELL = 'M12 3a6 6 0 0 0-6 6v4.5L4 17h16l-2-3.5V9a6 6 0 0 0-6-6Zm-2.25 17a2.4 2.4 0 0 0 4.5 0'
const WIRE = { taper: false, swell: 0.4, every: 30, glow: 6 } as const
/** Filters of our own. A kind of the page can have any name, so these have one that no page has. */
const ALL = '\u0000all'
const UNREAD = '\u0000unread'
/** So many rows are drawn at once. More follow before the last of them comes into sight. */
const PART = 60

/** What has arrived since the last look. Older ones that were fetched later are not news. */
function useArrived(
  items: readonly Dated[],
  loading: boolean,
  failed: boolean,
  isRead: (item: CentreNotification) => boolean,
) {
  const known = useRef<Set<string> | null>(null)
  /** Whether a load is on its way or has ended well, so that an empty list means what it says. */
  const asked = useRef(false)
  const oldest = useRef(Number.POSITIVE_INFINITY)
  const [arrived, setArrived] = useState<{ times: number; items: CentreNotification[] }>({
    times: 0,
    items: [],
  })
  const read = useRef(isRead)
  useEffect(() => {
    read.current = isRead
  })
  useEffect(() => {
    const before = known.current
    // An empty list on its way is not the first look, and nor is one that nobody has fetched.
    if (!before && items.length === 0 && (loading || failed || !asked.current)) {
      asked.current = loading && !failed
      return
    }
    // By their ids, because clocks differ and what happens at once arrives in any order.
    known.current = new Set([...(before ?? []), ...items.map(({ item }) => item.id)])
    const first = oldest.current
    for (const { time } of items) oldest.current = Math.min(oldest.current, time ?? first)
    if (!before) return
    const fresh = items.filter(
      ({ item, time }) =>
        !before.has(item.id) &&
        !read.current(item) &&
        (before.size === 0 || (time ?? first) >= first),
    )
    if (fresh.length > 0)
      setArrived(({ times }) => ({ times: times + 1, items: fresh.map(({ item }) => item) }))
  }, [items, loading, failed])
  return arrived
}

/** Up and down go from one to the next, past their buttons. */
function walk(event: KeyboardEvent<HTMLElement>) {
  const by = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  if (!by || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  const rows = [...event.currentTarget.querySelectorAll('.dz-centre-row')]
  const now = rows.findIndex((row) => row.contains(document.activeElement))
  const next = rows[now + by]?.querySelector<HTMLElement>('a, button')
  if (now < 0 || !next) return
  event.preventDefault()
  next.focus()
}

/** A bell with the number of unread ones, and behind it all that has happened, day by day. */
export function NotificationCentre({
  className,
  items: given,
  onReadChange,
  onItemPress,
  filters = [],
  onLoadMore,
  hasMore = false,
  loading = false,
  error,
  onRetry,
  announce = true,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  align = 'end',
  locale,
  renderLink,
  labels,
  signalLabels,
  onKeyDown,
  ...rest
}: NotificationCentreProps) {
  const words = { ...LABELS, ...labels }
  const { portal } = useDotzy()
  const [openState, setOpenState] = useState(defaultOpen)
  const open = openProp ?? openState
  /** Each is an object of its own, to tell a mark from one that was set later. */
  const [marks, setMarks] = useState<ReadonlyMap<string, { read: boolean }>>(new Map())
  const [unsaved, setUnsaved] = useState(false)
  const isRead = (item: CentreNotification) => item.read ?? marks.get(item.id)?.read ?? false
  // It may come from a server.
  const items = useMemo(() => given.filter(Boolean), [given])
  const sorted = useMemo(() => dated(items), [items])
  const unread = items.filter((item) => !isRead(item)).map(({ id }) => id)
  const arrived = useArrived(sorted, loading, Boolean(error), isRead)
  const [bell, burst] = useBurst<HTMLButtonElement>({ color: 'accent' })
  useEffect(() => {
    if (arrived.times > 0) burst()
  }, [arrived.times, burst])

  const mark = async (ids: string[], read: boolean) => {
    if (ids.length === 0) return
    const own = { read }
    setMarks((old) => new Map([...old, ...ids.map((id) => [id, own] as const)]))
    setUnsaved(false)
    try {
      await onReadChange?.(ids, read)
    } catch {
      setUnsaved(true)
      setMarks((now) => {
        const next = new Map(now)
        for (const id of ids) {
          const before = marks.get(id)
          if (next.get(id) !== own) continue
          if (before) next.set(id, before)
          else next.delete(id)
        }
        return next
      })
    }
  }
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next)
    onOpenChange?.(next)
  }
  const [only] = arrived.items

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger ref={bell} className="dz-bell" aria-label={words.bell(unread.length)}>
        <svg
          key={arrived.times}
          className="dz-bell-sign"
          data-rings={arrived.times > 0 || undefined}
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <path d={BELL} />
        </svg>
        {unread.length > 0 ? (
          <span className="dz-bell-count" aria-hidden="true">
            {unread.length > 99 ? '99+' : unread.length}
          </span>
        ) : null}
        <Wire
          className="dz-bell-wire"
          signal={loading ? 'busy' : unread.length > 0 ? 'live' : 'idle'}
          options={WIRE}
        />
      </Popover.Trigger>
      <span role="status" className="dz-hidden">
        {announce && arrived.items.length > 0 ? (
          // The same words again are news as well, so each time is another element.
          <span key={arrived.times}>
            {words.arrived(arrived.items.length)}
            {arrived.items.length === 1 ? <>: {only?.title}</> : null}
          </span>
        ) : null}
        {/* Inside of the open list it is an alert. */}
        {unsaved && !open ? <span> {words.notSaved}</span> : null}
      </span>
      <Popover.Portal container={portal}>
        <Popover.Positioner
          className="dz-centre-positioner"
          align={align}
          sideOffset={8}
          collisionPadding={8}
        >
          <Popover.Popup
            aria-label={words.title}
            {...rest}
            className={className ? `dz-centre ${className}` : 'dz-centre'}
            onKeyDown={(event) => {
              onKeyDown?.(event)
              walk(event)
            }}
          >
            <List
              {...{
                words,
                filters,
                sorted,
                unread,
                isRead,
                mark,
                unsaved,
                loading,
                error,
                onRetry,
              }}
              {...{ hasMore, onLoadMore, locale, onItemPress }}
              renderLink={renderLink ?? plainLink}
              spoken={{ ...SIGNAL_LABELS, ...signalLabels }}
              close={() => setOpen(false)}
            />
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  )
}

interface ListProps
  extends Pick<
    NotificationCentreProps,
    'error' | 'onRetry' | 'onLoadMore' | 'locale' | 'onItemPress'
  > {
  words: NotificationCentreLabels
  filters: readonly NotificationFilter[]
  sorted: readonly Dated[]
  unread: string[]
  isRead: (item: CentreNotification) => boolean
  mark: (ids: string[], read: boolean) => Promise<void>
  unsaved: boolean
  loading: boolean
  hasMore: boolean
  renderLink: RenderLink
  spoken: Partial<Record<Signal, string>>
  close: () => void
}

/** Lives inside the popup, so it is only made in a browser, and begins anew when it opens. */
function List({
  words,
  filters,
  sorted,
  unread,
  isRead,
  mark,
  unsaved,
  loading,
  error,
  onRetry,
  hasMore,
  onLoadMore,
  locale,
  onItemPress,
  renderLink,
  spoken,
  close,
}: ListProps) {
  const id = useId()
  const written = useLocale(locale)
  const [filter, setFilter] = useState(ALL)
  /** Were unread when the filter was chosen. They stay, or they would vanish under the pointer. */
  const [kept, setKept] = useState<ReadonlySet<string>>(new Set())
  const today = dayNumber(new Date())
  const { dayOf, clock, full } = useMemo(
    () => ({
      dayOf: dayWriter(written, today),
      clock: new Intl.DateTimeFormat(written, { timeStyle: 'short' }),
      full: new Intl.DateTimeFormat(written, { dateStyle: 'full', timeStyle: 'short' }),
    }),
    [written, today],
  )

  const shown = sorted.filter(({ item }) => {
    if (filter === ALL) return true
    if (filter === UNREAD) return !isRead(item) || kept.has(item.id)
    return item.kind === filter
  })
  const names = namesOf(shown, ({ item }) => item.id)
  const nameOf = new Map(shown.map((one, i) => [one, names[i] ?? '']))
  const first = loading && sorted.length === 0

  const list = useRef<HTMLElement>(null)
  const end = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(PART)
  const longer = shown.length > room
  useEffect(() => {
    if (!longer || !end.current) return
    const sight = new IntersectionObserver(
      (entries) => {
        // It hears only of a change, so a new one looks again if the end is still in sight.
        if (entries.some((entry) => entry.isIntersecting)) setRoom(room + PART)
      },
      { root: list.current, rootMargin: '600px' },
    )
    sight.observe(end.current)
    return () => sight.disconnect()
  }, [longer, room])

  return (
    <>
      <div className="dz-centre-head">
        <SegmentedControl
          label={words.title}
          options={[
            { value: ALL, label: words.all },
            { value: UNREAD, label: words.unread },
            ...filters,
          ]}
          value={filter}
          onValueChange={(next) => {
            setFilter(next)
            setKept(new Set(unread))
            setRoom(PART)
          }}
        />
        <Button
          size="small"
          variant="quiet"
          disabled={unread.length === 0}
          focusableWhenDisabled
          onClick={() => void mark(unread, true)}
        >
          {words.markAll}
        </Button>
      </div>
      {/* Not in the list, which may be scrolled far down. */}
      {unsaved ? (
        <p role="alert" className="dz-centre-unsaved">
          {words.notSaved}
        </p>
      ) : null}
      <section ref={list} className="dz-centre-list" aria-busy={loading || undefined}>
        {error ? (
          <div className="dz-centre-error">
            <Wire className="dz-centre-error-wire" signal="failed" options={WIRE} />
            <p role="alert">{error}</p>
            {onRetry ? (
              <Button
                size="small"
                variant="quiet"
                run={async () => {
                  await onRetry()
                }}
                // The button says that it failed, and can be pressed again.
                onRunError={() => {}}
                busyLabel={words.moreBusy}
                doneLabel={words.retry}
                failedLabel={words.moreFailed}
              >
                {words.retry}
              </Button>
            ) : null}
          </div>
        ) : null}
        {first ? (
          <div className="dz-centre-waiting">
            <span className="dz-hidden">{words.loading}</span>
            <Skeleton lines={2} />
            <Skeleton lines={2} />
            <Skeleton lines={2} />
          </div>
        ) : null}
        {shown.length === 0 && !first && !error ? (
          <Empty
            className="dz-centre-empty"
            title={sorted.length === 0 ? words.empty : words.emptyFiltered}
          />
        ) : null}
        {byDay(shown.slice(0, room)).map(({ day, items }) => (
          <div key={String(day)}>
            <h3 className="dz-centre-day" id={`${id}${day}`}>
              {day === null ? words.undated : dayOf(day)}
            </h3>
            <ul aria-labelledby={`${id}${day}`}>
              {items.map((one) => {
                const { item, time } = one
                const { title, description, signal, href, actions = [] } = item
                const read = isRead(item)
                const word = signal && spoken[signal]
                const press = () => {
                  if (!read) void mark([item.id], true)
                  if (href === undefined) onItemPress?.(item)
                  close()
                }
                const inside = (
                  <>
                    {read ? null : <span className="dz-hidden">{words.unread}: </span>}
                    {word ? <span className="dz-hidden">{word}: </span> : null}
                    {title}
                  </>
                )
                return (
                  <li
                    key={nameOf.get(one)}
                    className="dz-centre-row"
                    data-unread={read ? undefined : ''}
                    data-signal={signal}
                  >
                    <div className="dz-centre-text">
                      {href !== undefined ? (
                        renderLink({
                          href,
                          className: 'dz-centre-title dz-centre-press',
                          onClick: press,
                          children: inside,
                        })
                      ) : onItemPress ? (
                        <button
                          type="button"
                          className="dz-centre-title dz-centre-press"
                          onClick={press}
                        >
                          {inside}
                        </button>
                      ) : (
                        <div className="dz-centre-title">{inside}</div>
                      )}
                      {description ? (
                        <div className="dz-centre-description">{description}</div>
                      ) : null}
                      {actions.length > 0 ? (
                        <div className="dz-centre-actions">
                          {[...actions.entries()].map(([n, { label, onPress }]) => (
                            <Button
                              key={n}
                              size="small"
                              variant="quiet"
                              run={async () => {
                                await onPress()
                                if (!read) void mark([item.id], true)
                              }}
                            >
                              {label}
                            </Button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                    {time === undefined ? null : (
                      <time
                        className="dz-centre-time"
                        dateTime={new Date(time).toISOString()}
                        title={full.format(time)}
                      >
                        {clock.format(time)}
                      </time>
                    )}
                    <button
                      type="button"
                      className="dz-centre-mark"
                      aria-label={read ? words.markUnread : words.markRead}
                      onClick={() => void mark([item.id], !read)}
                    >
                      <Mark chosen={!read} />
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
        {longer ? <div ref={end} /> : null}
        {hasMore && onLoadMore && !first && !longer ? (
          <Button
            className="dz-centre-more"
            size="small"
            variant="quiet"
            run={async () => {
              await onLoadMore()
            }}
            // The button says that it failed, and can be pressed again.
            onRunError={() => {}}
            busyLabel={words.moreBusy}
            doneLabel={words.moreDone}
            failedLabel={words.moreFailed}
          >
            {words.more}
          </Button>
        ) : null}
      </section>
    </>
  )
}
