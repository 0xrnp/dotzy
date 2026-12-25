import { Popover } from '@base-ui/react/popover'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { Button } from '../button'
import { cssColor } from '../engine/palette'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { SegmentedControl } from '../toggle'
import { Wire } from '../wire'
import { DayList } from './day-list'
import {
  type CalendarEvent,
  type CalendarView,
  dayAt,
  dayNumber,
  isOn,
  period,
  readSpans,
  type Span,
  turn,
} from './days'
import { Month } from './month'
import { EventButton, type Press } from './view'
import { Week } from './week'
import { type EventCalendarLabels, labelsIn, writer } from './words'
import '../popover/popover.css'
import './event-calendar.css'

export interface EventCalendarProps<E extends CalendarEvent = CalendarEvent>
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'aria-label'> {
  /** Names the calendar for assistive technology. */
  label: string
  /** In any order. Times are shown in the time zone of the visitor. */
  events: readonly E[]
  /** `month` or `week`, when the page keeps it. */
  view?: CalendarView | undefined
  defaultView?: CalendarView | undefined
  onViewChange?: ((view: CalendarView) => void) | undefined
  /** A day of the month or week that is shown. */
  date?: Date | undefined
  /** Today, when left out. */
  defaultDate?: Date | undefined
  onDateChange?: ((date: Date) => void) | undefined
  /** Called when an event is pressed. Without it, a small window tells more about the event. */
  onEventPress?: ((event: E) => void) | undefined
  /** Events under each other on a day of a month. A button leads to the rest. */
  maxPerDay?: number | undefined
  /** The hour at the top of a week when it opens, from 0 to 23. */
  firstHour?: number | undefined
  /** The day a week starts with, from 0 for Sunday. That of the language when left out. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6 | undefined
  /** The time now, for a page that keeps its own clock. */
  now?: Date | undefined
  loading?: boolean | undefined
  loadingText?: string | undefined
  /** Language of names, dates and times. That of the page when left out. */
  locale?: string | undefined
  headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined
  labels?: Partial<EventCalendarLabels> | undefined
}

/** Narrower than this, in pixels, seven days beside each other have no room for words. */
const NARROW = 620
const WIRE = { taper: false, swell: 0.6, sag: 4, gap: 8, every: 60 } as const

const everyMinute = (tell: () => void) => {
  const timer = setInterval(tell, 5000)
  return () => clearInterval(timer)
}
const minuteNow = () => Math.floor(Date.now() / 60_000)
const unknown = () => null

const placeOf = (anchor: HTMLElement) => {
  let box = anchor.getBoundingClientRect()
  return {
    contextElement: anchor,
    getBoundingClientRect: () => {
      if (anchor.isConnected) box = anchor.getBoundingClientRect()
      return box
    },
  }
}

/** What an opened window is about: one event by its key, or all those of a day. */
interface Opened {
  anchor: HTMLElement
  /** Where the window stands: also once the button is gone, while the window fades away. */
  place: ReturnType<typeof placeOf>
  of: { event: string } | { day: number }
}

/** What an opened window shows. */
interface Shown<E> extends Pick<Opened, 'anchor' | 'place'> {
  title: string
  spans: readonly Span<E>[]
  day: boolean
}

const Details = ({ span, when }: { span: Span<CalendarEvent>; when: string }) => (
  <>
    <div className="dw-cal-when">{when}</div>
    {span.event.description}
  </>
)

/** Events in a month or a week, and in a list of days where there is no room for that. */
export function EventCalendar<E extends CalendarEvent>({
  label,
  events,
  view: viewProp,
  defaultView = 'month',
  onViewChange,
  date: dateProp,
  defaultDate,
  onDateChange,
  onEventPress,
  maxPerDay = 3,
  firstHour = 8,
  weekStartsOn,
  now: nowProp,
  loading = false,
  loadingText = 'Loading',
  locale,
  headingLevel = 3,
  labels,
  className,
  ...rest
}: EventCalendarProps<E>) {
  const Heading = `h${headingLevel}` as const
  const id = useId()
  const language = useLocale(locale)
  const words = { ...labelsIn(language), ...labels }
  const write = useMemo(() => writer(language), [language])
  const { portal } = useDotwork()
  const minute = useSyncExternalStore(everyMinute, minuteNow, unknown)
  const now = nowProp ?? (minute === null ? null : new Date(minute * 60_000))
  const today = now ? dayNumber(now) : null

  const root = useRef<HTMLElement>(null)
  const [narrow, setNarrow] = useState(false)
  useLayoutEffect(() => {
    const box = root.current
    if (!box) return
    const measure = () => setNarrow(box.clientWidth > 0 && box.clientWidth < NARROW)
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    measure()
    return () => observer.disconnect()
  }, [])

  const [keptView, setView] = useState(defaultView)
  const [keptDate, setDate] = useState(defaultDate)
  const [turned, setTurned] = useState<'back' | 'on' | null>(null)
  const [opened, setOpened] = useState<Opened | null>(null)
  const scrolled = useRef<number | null>(null)
  const view = viewProp ?? keptView
  const asked = dateProp ?? keptDate
  const known = asked && !Number.isNaN(asked.getTime()) ? asked : now
  // A server has another time zone than its visitors, so it would put events on other days.
  const date = minute === null ? null : known
  const spans = useMemo(() => readSpans(events), [events])
  const range = date && period(view, date, weekStartsOn ?? write.weekStartsOn)

  // Its words stay while it fades away.
  const last = useRef<Shown<E> | null>(null)
  if (opened) {
    const { anchor, place, of } = opened
    if ('day' in of) {
      const own = spans.filter((one) => isOn(one, of.day, range?.first ?? of.day))
      last.current = { anchor, place, title: write.full(dayAt(of.day)), spans: own, day: true }
    } else {
      const own = spans.filter(({ key }) => key === of.event)
      const [span] = own
      if (span) last.current = { anchor, place, title: span.event.title, spans: own, day: false }
    }
  }
  const shown = last.current
  // The page was turned, or the event is gone, and with it the button that the window stands at.
  useLayoutEffect(() => {
    if (opened && !opened.anchor.isConnected) setOpened(null)
  })

  const go = (next: Date, way: 'back' | 'on' | null) => {
    setTurned(way)
    setOpened(null)
    setDate(next)
    onDateChange?.(next)
  }

  const press: Press<E> = (span) => {
    const { color } = span.event
    return {
      style: color ? ({ '--dw-cal-color': cssColor(color) } as CSSProperties) : undefined,
      ...(onEventPress
        ? null
        : ({
            'aria-haspopup': 'dialog',
            'aria-expanded':
              opened !== null && 'event' in opened.of && opened.of.event === span.key,
          } as const)),
      onClick: ({ currentTarget }) => {
        if (onEventPress) {
          setOpened(null)
          onEventPress(span.event)
        } else {
          toggle(currentTarget, { event: span.key })
        }
      },
    }
  }
  const toggle = (anchor: HTMLElement, of: Opened['of']) =>
    setOpened((old) => (old?.anchor === anchor ? null : { anchor, place: placeOf(anchor), of }))

  let title = ''
  let page: ReactNode = null
  if (date && range) {
    const shared = { spans, first: range.first, today, write, words, press }
    title = view === 'month' ? write.month(date) : write.week(range.first)
    if (narrow) {
      const month = view === 'month' ? date.getMonth() : null
      page = <DayList {...shared} days={range.days} month={month} />
    } else if (view === 'month') {
      page = (
        <Month
          {...shared}
          days={range.days}
          month={date.getMonth()}
          most={Math.max(1, Math.floor(maxPerDay) || 1)}
          onMore={(anchor, day) => toggle(anchor, { day })}
        />
      )
    } else page = <Week {...shared} now={now} firstHour={firstHour} scrolled={scrolled} />
  }

  return (
    <section
      {...rest}
      ref={root}
      className={className ? `dw-cal ${className}` : 'dw-cal'}
      aria-label={label}
      aria-busy={loading || undefined}
      data-narrow={narrow || undefined}
    >
      <div className="dw-cal-head">
        <Heading className="dw-cal-title" aria-live="polite">
          <bdi>{title}</bdi>
        </Heading>
        <div className="dw-cal-turn">
          <button
            type="button"
            aria-label={view === 'month' ? words.previousMonth : words.previousWeek}
            onClick={() => date && go(turn(view, date, -1), 'back')}
          >
            <Icon name="left" />
          </button>
          <Button
            variant="quiet"
            size="small"
            onClick={() => {
              if (today === null || !date) return
              go(dayAt(today), today < dayNumber(date) ? 'back' : 'on')
            }}
          >
            {words.today}
          </Button>
          <button
            type="button"
            aria-label={view === 'month' ? words.nextMonth : words.nextWeek}
            onClick={() => date && go(turn(view, date, 1), 'on')}
          >
            <Icon name="right" />
          </button>
        </div>
        <SegmentedControl<CalendarView>
          className="dw-cal-view"
          label={words.view}
          value={view}
          options={[
            { value: 'month', label: words.month },
            { value: 'week', label: words.week },
          ]}
          onValueChange={(next) => {
            setTurned(null)
            setOpened(null)
            setView(next)
            onViewChange?.(next)
          }}
        />
      </div>
      <Wire className="dw-cal-wire" signal={loading ? 'busy' : 'idle'} options={WIRE} />
      <span role="status" className="dw-hidden">
        {loading ? loadingText : null}
      </span>
      {page ? (
        <div key={`${view} ${title}`} className="dw-cal-page" data-turned={turned ?? undefined}>
          {page}
        </div>
      ) : (
        <ul className="dw-cal-plain">
          {spans.map((span) => (
            <li key={span.key}>
              <time dateTime={span.start.toISOString()} suppressHydrationWarning>
                {write.when(span)}
              </time>{' '}
              {span.event.title}
            </li>
          ))}
        </ul>
      )}
      <Popover.Root
        open={opened !== null}
        onOpenChange={(open, { event }) => {
          // The button that opened it closes it by itself.
          const target = event.target
          if (!open && target instanceof Node && opened?.anchor.contains(target)) return
          if (!open) setOpened(null)
        }}
      >
        <Popover.Portal container={portal}>
          <Popover.Positioner
            className="dw-popover-positioner"
            anchor={shown?.place ?? null}
            sideOffset={6}
            collisionPadding={8}
          >
            <Popover.Popup
              className="dw-popover dw-cal-more"
              aria-labelledby={`${id}more`}
              finalFocus={() => shown?.anchor ?? true}
            >
              <strong id={`${id}more`}>{shown?.title}</strong>
              {shown?.day ? (
                <ul>
                  {shown.spans.map((span) => (
                    <li key={span.key}>
                      {onEventPress ? (
                        <EventButton
                          span={span}
                          press={press}
                          write={write}
                          look="row"
                          time={span.whole ? words.allDay : write.times(span)}
                        />
                      ) : (
                        <>
                          {span.event.title}
                          <Details span={span} when={write.when(span)} />
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                shown?.spans.map((span) => (
                  <Details key={span.key} span={span} when={write.when(span)} />
                ))
              )}
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </section>
  )
}
