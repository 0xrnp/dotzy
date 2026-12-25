import type { CSSProperties, ReactNode } from 'react'
import { type CalendarEvent, dayAt, type Piece, type Span } from './days'
import type { EventCalendarLabels, Writer } from './words'

/** What a button for an event needs, wherever it stands. */
export type Press<E> = (span: Span<E>) => {
  style: CSSProperties | undefined
  'aria-haspopup'?: 'dialog'
  'aria-expanded'?: boolean
  onClick: (event: { currentTarget: HTMLElement }) => void
}

export interface ViewProps<E> {
  spans: readonly Span<E>[]
  /** The first day that is shown. */
  first: number
  today: number | null
  write: Writer
  words: EventCalendarLabels
  press: Press<E>
}

interface EventButtonProps<E> extends Pick<ViewProps<E>, 'press' | 'write'> {
  span: Span<E>
  /** Shown before the title. */
  time?: string | undefined
  look: 'bar' | 'line' | 'block' | 'row'
  style?: CSSProperties | undefined
  before?: boolean | undefined
  after?: boolean | undefined
}

export function EventButton<E extends CalendarEvent>({
  span,
  press,
  write,
  time,
  look,
  style,
  before,
  after,
}: EventButtonProps<E>) {
  const { style: own, ...rest } = press(span)
  return (
    <button
      {...rest}
      type="button"
      className="dw-cal-event"
      data-look={look}
      data-before={before || undefined}
      data-after={after || undefined}
      aria-label={`${span.event.title}, ${write.when(span)}`}
      style={{ ...own, ...style }}
    >
      {time && look !== 'block' ? <span className="dw-cal-time">{time} </span> : null}
      {span.event.title}
      {time && look === 'block' ? <span className="dw-cal-time"> {time}</span> : null}
    </button>
  )
}

interface DayRowProps<E> extends Omit<ViewProps<E>, 'spans'> {
  pieces: readonly Piece<E>[]
  /** Lanes there is room for, so that every week is as high. */
  room: number
  /** The day itself, above its events. */
  head: (day: number) => ReactNode
  /** Under the events of a day, by its place in the row. */
  foot?: ((at: number) => ReactNode) | undefined
  outside?: ((day: number) => boolean) | undefined
}

/**
 * Seven days with their events. In the document each day has the events that start on it, so it
 * reads as a list, also where an event lies over several days.
 */
export function DayRow<E extends CalendarEvent>({
  first,
  today,
  write,
  words,
  press,
  pieces,
  room,
  head,
  foot,
  outside,
}: DayRowProps<E>) {
  return (
    <ul
      className="dw-cal-row"
      style={{ gridTemplateRows: `auto repeat(${room}, var(--dw-cal-lane)) 6px` }}
    >
      {Array.from({ length: 7 }, (_, at) => first + at).map((day, at) => (
        <li key={day} className="dw-cal-day">
          <div
            className="dw-cal-cell"
            style={{ gridColumn: at + 1 }}
            data-today={day === today || undefined}
            data-outside={outside?.(day) || undefined}
          >
            <span className="dw-hidden">
              {day === today ? `${words.today}, ` : null}
              {write.full(dayAt(day))}
            </span>
            {head(day)}
          </div>
          {pieces
            .filter(({ from }) => from === at)
            .map(({ span, from, to, lane, before, after }) => (
              <EventButton
                key={span.key}
                span={span}
                press={press}
                write={write}
                look={span.whole ? 'bar' : 'line'}
                time={span.whole ? undefined : write.time(span.start)}
                before={before}
                after={after}
                style={{ gridColumn: `${from + 1} / span ${to - from + 1}`, gridRow: lane + 2 }}
              />
            ))}
          {foot?.(at)}
        </li>
      ))}
    </ul>
  )
}
