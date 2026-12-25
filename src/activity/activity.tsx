import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type PointerEvent,
  type ReactNode,
  useId,
  useMemo,
  useState,
} from 'react'
import { useWidth } from '../chart/use-plot'
import { toIsoDay } from '../date-picker/dates'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { type ActivityDay, type ActivityTotals, lastDay, readYear, toDate, type Year } from './year'
import './activity.css'

export interface ActivityLabels {
  month: string
  total: string
  active: string
  busiest: string
  less: string
  more: string
}

export interface ActivityProps
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children' | 'className'> {
  className?: string | undefined
  /** Says what is counted. */
  label: ReactNode
  /** Days without anything may be left out. Two entries for one day are added up. */
  data: readonly ActivityDay[]
  /** The last day shown. Today when left out. */
  end?: string | undefined
  /** The visitor's own language when left out. */
  locale?: string | undefined
  countText?: ((count: number) => string) | undefined
  /** The year in words, under the label. */
  totalText?: ((totals: ActivityTotals) => string) | undefined
  /** Said while no day is being pointed at. */
  busiestText?: ((day: string, count: string) => string) | undefined
  labels?: Partial<ActivityLabels> | undefined
}

const LABELS: ActivityLabels = {
  month: 'Month',
  total: 'Total',
  active: 'Active days',
  busiest: 'Busiest day',
  less: 'less',
  more: 'more',
}
/** Pixels from one day to the next. */
const SMALLEST = 11
const LARGEST = 22
/** Room for the names of the weekdays. */
const SIDE = 40

/** Where a day stands, when the weeks run on in rows of `perRow`. */
const place = (index: number, lead: number, perRow: number) => {
  const week = Math.floor((index + lead) / 7)
  return { row: Math.floor(week / perRow), column: week % perRow, day: (index + lead) % 7 }
}

/** Every day. It stays as it is while the pointer moves over it. */
const Days = memo(function Days({ year, perRow }: { year: Year; perRow: number }) {
  return year.cells.map(({ date, level }, i) => {
    const { row, column, day } = place(i, year.lead, perRow)
    return (
      <span
        key={date}
        className="dz-activity-day"
        data-level={level}
        style={{ '--dz-row': row, '--dz-column': column, '--dz-day': day } as CSSProperties}
      />
    )
  })
})

export function Activity({
  className,
  label,
  data,
  end,
  locale,
  countText,
  totalText,
  busiestText = (day, count) => `Busiest: ${day}, ${count}`,
  labels,
  ...rest
}: ActivityProps) {
  const id = useId()
  const live = useLive()
  const [box, width] = useWidth<HTMLDivElement>()
  const [picked, setPicked] = useState<number | null>(null)
  const words = { ...LABELS, ...labels }

  // A server does not know the visitor's day, so it ends with the data.
  const until = end ?? (live ? toIsoDay(new Date()) : (lastDay(data) ?? '1970-12-31'))
  const language = useLocale(locale) ?? navigator.language
  const counted =
    countText ??
    ((count: number) => `${count.toLocaleString(language)} ${count === 1 ? 'time' : 'times'}`)
  const summed =
    totalText ??
    (({ count, active, longest }: ActivityTotals) =>
      count === 0
        ? 'Nothing in the last year.'
        : `${counted(count)} on ${active} ${active === 1 ? 'day' : 'days'} in the last year. The longest run was ${longest} ${longest === 1 ? 'day' : 'days'}.`)
  const year = useMemo(() => readYear(data, until, language), [data, until, language])
  const { cells, lead, weeks, months, totals } = year

  const write = useMemo(() => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(language, { ...options, timeZone: 'UTC' })
    return {
      day: format({ weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }),
      weekday: format({ weekday: 'short' }),
      month: format({ month: 'short' }),
      longMonth: format({ month: 'long', year: 'numeric' }),
    }
  }, [language])

  // Rather than days too small to see, a narrow page gets half a year under the other.
  const rows = width === 0 ? 1 : Math.max(1, Math.ceil((weeks * SMALLEST) / (width - SIDE)))
  const perRow = Math.ceil(weeks / rows)
  const size =
    width === 0 ? 14 : Math.min(LARGEST, Math.max(6, Math.floor((width - SIDE) / perRow)))

  const last = cells.length - 1
  const at = picked === null ? null : Math.min(picked, last)
  const spot = at === null ? null : place(at, lead, perRow)
  const read = (day: ActivityDay) => `${write.day.format(toDate(day.date))}: ${counted(day.count)}`
  const shown = cells[at ?? last]

  const point = (event: PointerEvent) => {
    const edge = event.currentTarget.getBoundingClientRect()
    const column = Math.floor((event.clientX - edge.left) / size)
    const down = event.clientY - edge.top
    const rowHeight = edge.height / rows
    const row = Math.min(rows - 1, Math.floor(down / rowHeight))
    // The names of the months are above the days.
    const day = Math.floor((down - row * rowHeight - (rowHeight - size * 7)) / size)
    const index = (row * perRow + column) * 7 + day - lead
    const inside = column >= 0 && column < perRow && day >= 0 && day < 7
    setPicked(inside && index >= 0 && index <= last ? index : null)
  }
  // The input would take the arrows as one day each, in both directions.
  const keys = (event: KeyboardEvent) => {
    const step = { ArrowUp: -1, ArrowDown: 1, ArrowLeft: -7, ArrowRight: 7 }[event.key]
    if (step === undefined) return
    event.preventDefault()
    const next = (at ?? last) + step
    if (next >= 0 && next <= last) setPicked(next)
  }

  /** The names of months, where there is room for one. */
  const names: { key: string; row: number; column: number; text: string }[] = []
  let index = 0
  for (const month of months) {
    const { row, column } = place(index, lead, perRow)
    index += month.days.length
    const before = names.at(-1)
    if (before?.row === row && column - before.column < 3) names.pop()
    if (column > perRow - 2) continue
    names.push({ key: month.key, row, column, text: write.month.format(month.first) })
  }

  // Monday, Wednesday and Friday, wherever the week begins.
  const weekdays = cells.slice(0, 7).flatMap(({ date }, i) => {
    if (toDate(date).getUTCDay() % 2 === 0) return []
    const text = write.weekday.format(toDate(date))
    return Array.from({ length: rows }, (_, row) => ({ row, day: (i + lead) % 7, text }))
  })

  return (
    <figure
      {...rest}
      className={className ? `dz-activity ${className}` : 'dz-activity'}
      aria-labelledby={`${id}-label`}
    >
      <figcaption>
        <span id={`${id}-label`} className="dz-activity-label">
          {label}
        </span>
        <span className="dz-activity-total">{summed(totals)}</span>
      </figcaption>

      <div ref={box} className="dz-activity-box">
        <div
          className="dz-activity-year"
          style={
            {
              '--dz-size': `${size}px`,
              '--dz-columns': perRow,
              '--dz-rows': rows,
              '--dz-side': `${SIDE}px`,
            } as CSSProperties
          }
        >
          <span className="dz-activity-names" aria-hidden="true">
            {weekdays.map(({ row, day, text }) => (
              <span
                key={`${row} ${day}`}
                className="dz-activity-weekday"
                style={{ '--dz-row': row, '--dz-day': day } as CSSProperties}
                suppressHydrationWarning
              >
                {text}
              </span>
            ))}
            {names.map(({ key, row, column, text }) => (
              <span
                key={key}
                className="dz-activity-month"
                style={{ '--dz-row': row, '--dz-column': column } as CSSProperties}
                suppressHydrationWarning
              >
                {text}
              </span>
            ))}
          </span>
          {/* A label, because a press anywhere in it is a press on the input. */}
          <label
            className="dz-activity-days"
            onPointerMove={point}
            onPointerDown={point}
            onPointerLeave={(event) => {
              const input = event.currentTarget.querySelector('input')
              if (document.activeElement !== input) setPicked(null)
            }}
            // The default would take focus away again.
            onMouseDown={(event) => {
              event.preventDefault()
              event.currentTarget.querySelector('input')?.focus({ preventScroll: true })
            }}
          >
            <input
              type="range"
              className="dz-activity-input"
              min={0}
              max={last}
              step={1}
              value={at ?? last}
              aria-labelledby={`${id}-label`}
              aria-valuetext={shown ? read(shown) : undefined}
              onChange={(event) => setPicked(event.currentTarget.valueAsNumber)}
              onKeyDown={keys}
              onFocus={() => setPicked((now) => now ?? last)}
              onBlur={() => setPicked(null)}
            />
            <span aria-hidden="true">
              <Days year={year} perRow={perRow} />
              {spot ? (
                <span
                  className="dz-activity-cursor"
                  style={
                    {
                      '--dz-row': spot.row,
                      '--dz-column': spot.column,
                      '--dz-day': spot.day,
                    } as CSSProperties
                  }
                />
              ) : null}
            </span>
          </label>
        </div>
      </div>

      <div className="dz-activity-foot" aria-hidden="true">
        <span className="dz-activity-reading" suppressHydrationWarning>
          {at !== null && shown
            ? read(shown)
            : totals.busiest
              ? busiestText(
                  write.day.format(toDate(totals.busiest.date)),
                  counted(totals.busiest.count),
                )
              : null}
        </span>
        <span className="dz-activity-scale">
          {words.less}
          {[0, 1, 2, 3, 4].map((level) => (
            <span key={level} className="dz-activity-day" data-level={level} />
          ))}
          {words.more}
        </span>
      </div>

      <div className="dz-hidden">
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{words.month}</th>
              <th scope="col">{words.total}</th>
              <th scope="col">{words.active}</th>
              <th scope="col">{words.busiest}</th>
            </tr>
          </thead>
          <tbody>
            {months.map(({ key, first, days }) => {
              const best = days.reduce((a, b) => (b.count > a.count ? b : a))
              return (
                <tr key={key}>
                  <th scope="row" suppressHydrationWarning>
                    {write.longMonth.format(first)}
                  </th>
                  <td>{counted(days.reduce((sum, day) => sum + day.count, 0))}</td>
                  <td>{days.filter((day) => day.count > 0).length}</td>
                  <td suppressHydrationWarning>{best.count > 0 ? read(best) : ''}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
