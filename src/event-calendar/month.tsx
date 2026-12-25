import { type CalendarEvent, dayAt, lanes, trim } from './days'
import { DayRow, type ViewProps } from './view'

interface MonthProps<E> extends ViewProps<E> {
  days: number
  /** From 0 for January. */
  month: number
  /** Events under each other. `Infinity` for all of them. */
  most: number
  onMore: (anchor: HTMLElement, day: number) => void
}

export function Month<E extends CalendarEvent>({
  spans,
  days,
  month,
  most,
  onMore,
  ...shared
}: MonthProps<E>) {
  const { first, write, words } = shared
  const weeks = Array.from({ length: days / 7 }, (_, i) => first + i * 7).map((start) => ({
    start,
    pieces: lanes(spans, start, 7, first),
  }))
  const room = Number.isFinite(most)
    ? most
    : weeks.flatMap(({ pieces }) => pieces).reduce((all, { lane }) => Math.max(all, lane + 1), 1)
  const week = Array.from({ length: 7 }, (_, at) => first + at)
  return (
    <div className="dz-cal-month">
      <div className="dz-cal-weekdays" aria-hidden="true">
        {week.map((day) => (
          <span key={day}>{write.weekday(dayAt(day))}</span>
        ))}
      </div>
      {weeks.map(({ start, pieces }) => {
        const { shown, more } = trim(pieces, room, 7)
        return (
          <DayRow
            key={start}
            {...shared}
            first={start}
            pieces={shown}
            room={room}
            outside={(day) => dayAt(day).getMonth() !== month}
            head={(day) => (
              <span className="dz-cal-number" aria-hidden="true">
                {write.day(dayAt(day))}
              </span>
            )}
            foot={(at) => {
              const count = more[at] ?? 0
              if (count === 0) return null
              const day = start + at
              return (
                <button
                  type="button"
                  className="dz-cal-rest"
                  aria-haspopup="dialog"
                  aria-label={`${words.more(count)}, ${write.full(dayAt(day))}`}
                  style={{ gridColumn: at + 1, gridRow: room + 1 }}
                  onClick={({ currentTarget }) => onMore(currentTarget, day)}
                >
                  {words.more(count)}
                </button>
              )
            }}
          />
        )
      })}
    </div>
  )
}
