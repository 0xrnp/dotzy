import { type CalendarEvent, dayAt, lanes, type Span, trim } from './days'
import { DayRow, type ViewProps } from './view'

interface MonthProps<E> extends ViewProps<E> {
  days: number
  /** From 0 for January. */
  month: number
  most: number
  onMore: (anchor: HTMLElement, day: number, spans: readonly Span<E>[]) => void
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
  const week = Array.from({ length: 7 }, (_, at) => first + at)
  return (
    <div className="dw-cal-month">
      <div className="dw-cal-weekdays" aria-hidden="true">
        {week.map((day) => (
          <span key={day}>{write.weekday(dayAt(day))}</span>
        ))}
      </div>
      {Array.from({ length: days / 7 }, (_, i) => first + i * 7).map((start) => {
        const { shown, more } = trim(lanes(spans, start, 7), most, 7)
        return (
          <DayRow
            key={start}
            {...shared}
            first={start}
            pieces={shown}
            room={most}
            outside={(day) => dayAt(day).getMonth() !== month}
            head={(day) => (
              <span className="dw-cal-number" aria-hidden="true">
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
                  className="dw-cal-rest"
                  aria-haspopup="dialog"
                  aria-label={`${words.more(count)}, ${write.full(dayAt(day))}`}
                  style={{ gridColumn: at + 1, gridRow: most + 1 }}
                  onClick={({ currentTarget }) =>
                    onMore(
                      currentTarget,
                      day,
                      spans.filter(
                        (one) => one.from <= day && day <= (one.whole ? one.to : one.from),
                      ),
                    )
                  }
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
