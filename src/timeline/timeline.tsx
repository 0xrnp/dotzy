import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import './timeline.css'

export interface TimelineItem {
  id: string
  title: ReactNode
  /** A `Date`, milliseconds, or text such as `2026-11-02` for a whole day. */
  time?: Date | number | string | undefined
  /** How it went. Without it, what has happened is lit and what has not is not. */
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  content?: ReactNode
}

export interface TimelineProps
  extends Omit<ComponentPropsWithoutRef<'ol'>, 'children' | 'className' | 'aria-label'> {
  className?: string | undefined
  /** Names the list for assistive technology. */
  label: string
  /** In order of time, either way round. */
  items: readonly TimelineItem[]
  /** Where the light ends. The current time if left out, and then it moves by itself. */
  now?: Date | number | undefined
  /** Writes a time. `wholeDay` says that only the day is known. */
  formatTime?: ((time: Date, wholeDay: boolean) => string) | undefined
  /** Said beside an item that is still to come. */
  upcomingLabel?: ReactNode
  signalLabels?: Partial<Record<Signal, string>> | undefined
  emptyText?: ReactNode
}

const WIRE = { swell: 0.5, sag: 6, gap: 6, every: 40 } as const
const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  live: 'live',
  busy: 'in progress',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'skipped',
}
/** The longest wait a timer can hold, a little under 25 days. */
const LONGEST = 2 ** 31 - 1

const DAY = /^(\d{4})-(\d{2})-(\d{2})$/
function readTime(time: TimelineItem['time']) {
  if (time === undefined) return null
  const day = typeof time === 'string' ? DAY.exec(time) : null
  // `new Date('2026-11-02')` is midnight in London, which is still the day before in New York.
  const at = day ? new Date(Number(day[1]), Number(day[2]) - 1, Number(day[3])) : new Date(time)
  if (Number.isNaN(at.getTime())) return null
  return { at, wholeDay: day !== null, machine: day ? day[0] : at.toISOString() }
}

/** The time now, renewed when `next` arrives. */
function useNow(fixed: number | undefined, times: readonly number[], live: boolean) {
  const [now, setNow] = useState(() => fixed ?? Date.now())
  const next = Math.min(...times.filter((time) => time > now))
  useEffect(() => {
    if (fixed !== undefined || !Number.isFinite(next)) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const wait = () => {
      const left = next - Date.now()
      if (left > 0) timer = setTimeout(wait, Math.min(left, LONGEST))
      else setNow(Date.now())
    }
    wait()
    return () => clearTimeout(timer)
  }, [fixed, next])
  // A server may draw a page once and send it for weeks, so it does not say what is to come.
  return fixed ?? (live ? now : Number.POSITIVE_INFINITY)
}

export function Timeline({
  className,
  label,
  items,
  now: fixed,
  formatTime,
  upcomingLabel = 'upcoming',
  signalLabels,
  emptyText = 'Nothing has happened yet',
  ...rest
}: TimelineProps) {
  const locale = useLocale()
  const live = useLive()
  const read = items.map((item) => ({ item, time: readTime(item.time) }))
  const times = read.flatMap(({ time }) => (time ? [time.at.getTime()] : []))
  const now = useNow(fixed?.valueOf(), times, live)
  const newestFirst = (times[0] ?? 0) > (times.at(-1) ?? 0)

  const format =
    formatTime ??
    ((time: Date, wholeDay: boolean) =>
      new Intl.DateTimeFormat(locale, {
        dateStyle: 'medium',
        ...(wholeDay ? {} : { timeStyle: 'short' }),
        // The zone of a server would be wrong for almost everyone.
        ...(live || wholeDay ? {} : { timeZone: 'UTC' }),
      }).format(time))

  /** When an item without a time happened: with the one before it. */
  const whenOf = (index: number): number => {
    const step = newestFirst ? 1 : -1
    for (let i = index; i >= 0 && i < read.length; i += step) {
      const time = read[i]?.time
      if (time) return time.at.getTime()
    }
    return Number.NEGATIVE_INFINITY
  }

  if (items.length === 0) return <p className="dz-timeline-empty">{emptyText}</p>
  return (
    <ol
      {...rest}
      aria-label={label}
      className={className ? `dz-timeline ${className}` : 'dz-timeline'}
      data-newest-first={newestFirst || undefined}
    >
      {read.map(({ item, time }, i) => {
        const ahead = whenOf(i) > now
        const word = item.signal && { ...SIGNAL_LABELS, ...signalLabels }[item.signal]
        // The wire to the next item belongs to the earlier of the two, and fills until the later.
        const early = newestFirst ? i + 1 : i
        const late = newestFirst ? i : i + 1
        const from = whenOf(early)
        const span = whenOf(late) - from
        const share = span > 0 ? Math.min(1, Math.max(0, (now - from) / span)) : from > now ? 0 : 1
        const { signal, color } = read[early]?.item ?? {}
        return (
          <li key={item.id} data-signal={item.signal} data-ahead={ahead || undefined}>
            <span
              className="dz-timeline-rail"
              aria-hidden="true"
              style={
                item.color
                  ? ({ '--dz-timeline-color': cssColor(item.color) } as CSSProperties)
                  : undefined
              }
            >
              <span className="dz-timeline-node" />
              {i < read.length - 1 ? (
                <span className="dz-timeline-link">
                  <Wire
                    signal={signal ?? 'idle'}
                    value={signal ? undefined : share}
                    color={color}
                    options={WIRE}
                  />
                </span>
              ) : null}
            </span>
            <div className="dz-timeline-text">
              <div className="dz-timeline-title">{item.title}</div>
              <div className="dz-timeline-when">
                {time ? (
                  <time dateTime={time.machine} suppressHydrationWarning>
                    {format(time.at, time.wholeDay)}
                  </time>
                ) : null}
                {word ? <span className="dz-timeline-word">{word}</span> : null}
                {ahead && !word ? <span>{upcomingLabel}</span> : null}
              </div>
              {item.content ? <div className="dz-timeline-content">{item.content}</div> : null}
            </div>
          </li>
        )
      })}
    </ol>
  )
}
