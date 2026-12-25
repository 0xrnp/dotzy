import { type CalendarEvent, dayAt, isOn } from './days'
import { EventButton, type ViewProps } from './view'

interface DayListProps<E> extends ViewProps<E> {
  days: number
  /** Only days of this month, from 0 for January. */
  month: number | null
}

/** Days with something on them, below each other. */
export function DayList<E extends CalendarEvent>({
  spans,
  first,
  days,
  month,
  today,
  write,
  words,
  press,
}: DayListProps<E>) {
  const shown = Array.from({ length: days }, (_, i) => first + i).filter(
    (day) => month === null || dayAt(day).getMonth() === month,
  )
  const filled = shown
    .map((day) => ({
      day,
      // The day on which a night began may not be here, so it is on the first one.
      own: spans.filter(
        (one) => isOn(one, day) || (day === shown[0] && one.from < day && day <= one.to),
      ),
    }))
    .filter(({ own }) => own.length > 0)
  if (filled.length === 0) return <p className="dw-cal-nothing">{words.nothing}</p>
  return (
    <ul className="dw-cal-list">
      {filled.map(({ day, own }) => (
        <li key={day}>
          <div className="dw-cal-date" data-today={day === today || undefined}>
            {write.full(dayAt(day))}
            {day === today ? <span className="dw-cal-today">{words.today}</span> : null}
          </div>
          <ul>
            {own.map((span) => (
              <li key={span.key}>
                <EventButton
                  span={span}
                  press={press}
                  write={write}
                  look="row"
                  time={span.whole ? words.allDay : write.times(span)}
                />
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  )
}
