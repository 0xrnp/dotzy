import { type RefObject, useLayoutEffect, useRef } from 'react'
import { ScrollArea } from '../scroll-area'
import { Wire } from '../wire'
import {
  blocks,
  type CalendarEvent,
  dayAt,
  dayNumber,
  HOUR,
  lanes,
  minuteOf,
  WHOLE_DAY,
} from './days'
import { DayRow, EventButton, type ViewProps } from './view'

interface WeekProps<E> extends ViewProps<E> {
  now: Date | null
  firstHour: number
  /** How far it is scrolled, for the next week that is opened. */
  scrolled: RefObject<number | null>
}

const NOW = { taper: false, swell: 0.4, sag: 0, gap: 4, every: 40, strands: 2 } as const
const share = (minutes: number) => `${(minutes / WHOLE_DAY) * 100}%`

export function Week<E extends CalendarEvent>({
  spans,
  now,
  firstHour,
  scrolled,
  ...shared
}: WeekProps<E>) {
  const { first, today, write, words, press } = shared
  const hours = useRef<HTMLDivElement>(null)
  const whole = lanes(
    spans.filter((span) => span.whole),
    first,
    7,
  )
  const days = Array.from({ length: 7 }, (_, at) => {
    const day = first + at
    return { day, parts: blocks(spans, day) }
  })
  const earliest = Math.min(
    firstHour * HOUR,
    // The end of a night does not make the day begin at midnight.
    ...days.flatMap(({ day, parts }) =>
      parts.flatMap(({ span, top }) => (span.from === day ? [top] : [])),
    ),
  )

  // A little above, clear of the faded edge.
  const opensAt = useRef(Math.max(0, earliest - HOUR / 2))
  useLayoutEffect(() => {
    const view = hours.current?.closest<HTMLElement>('.dw-scroll-viewport')
    if (!view) return
    const start = (opensAt.current / WHOLE_DAY) * view.scrollHeight
    view.scrollTop = scrolled.current ?? start
    const keep = () => {
      scrolled.current = view.scrollTop
    }
    view.addEventListener('scroll', keep, { passive: true })
    return () => view.removeEventListener('scroll', keep)
  }, [scrolled])

  return (
    <div className="dw-cal-weeks">
      <DayRow
        {...shared}
        pieces={whole}
        room={whole.reduce((most, { lane }) => Math.max(most, lane + 1), 0)}
        head={(day) => (
          <span className="dw-cal-number" aria-hidden="true">
            <span className="dw-cal-weekday">{write.weekday(dayAt(day))}</span>{' '}
            {write.day(dayAt(day))}
          </span>
        )}
      />
      <ScrollArea label={words.hours} className="dw-cal-scroll">
        <div ref={hours} className="dw-cal-hours">
          <div className="dw-cal-scale" aria-hidden="true">
            {Array.from({ length: 24 }, (_, hour) => new Date(2026, 0, 1, hour)).map((hour) => (
              <span key={hour.getHours()}>{hour.getHours() > 0 ? write.time(hour) : null}</span>
            ))}
          </div>
          <ul className="dw-cal-columns">
            {days.map(({ day, parts }) => (
              <li key={day} className="dw-cal-column" data-today={day === today || undefined}>
                {parts.length > 0 ? (
                  <span className="dw-hidden">{write.full(dayAt(day))}</span>
                ) : null}
                {parts.map(({ span, top, bottom, left, width }) => (
                  <EventButton
                    key={span.key}
                    span={span}
                    press={press}
                    write={write}
                    look="block"
                    time={write.time(span.start)}
                    before={span.from < day}
                    after={span.to > day}
                    style={{
                      top: share(top),
                      height: share(bottom - top),
                      insetInlineStart: `${left * 100}%`,
                      width: `${width * 100}%`,
                    }}
                  />
                ))}
                {now && day === dayNumber(now) ? (
                  <Wire
                    className="dw-cal-now"
                    signal="live"
                    options={NOW}
                    style={{ top: share(minuteOf(now)) }}
                  />
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      </ScrollArea>
    </div>
  )
}
