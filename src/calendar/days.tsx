import { type DayButtonProps, DayPicker, type Matcher } from '@daypicker/react'
import {
  type ComponentProps,
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { intlFor, toLocalDay } from '../date-picker/dates'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { type DayRange, dayOf, isoOf } from './range'
import '../date-picker/date-picker.css'
import './days.css'

export interface DayMark {
  /** The day it is about. */
  date: Date
  /** What is on that day, in words. */
  label: string
  color?: Tone | undefined
}

export interface DayWords {
  previousMonthLabel?: string | undefined
  nextMonthLabel?: string | undefined
  todayLabel?: string | undefined
  selectedLabel?: string | undefined
  /** Said of the first day of a range. */
  firstLabel?: string | undefined
  /** Said of the last day of a range. */
  lastLabel?: string | undefined
}

/** Which days there are. */
export interface DayLimits {
  /** The first day that can be chosen. */
  min?: Date | undefined
  /** The last day that can be chosen. */
  max?: Date | undefined
  /**
   * Days that cannot be chosen: a list, or a function that is asked about each. A range cannot go
   * across one: choosing a day behind it begins a new range there.
   */
  disabledDates?: readonly Date[] | ((date: Date) => boolean) | undefined
}

interface DaysProps extends DayLimits, DayWords {
  /** For one day, both are the same. */
  chosen: DayRange | null
  range: boolean
  /** The first day of a range is chosen and the last is not. */
  pending?: boolean | undefined
  /** The day that would be the other end. */
  pointed?: Date | null | undefined
  onPick: (day: Date) => void
  /** The pointer or the focus is on another day. */
  onPoint?: ((day: Date) => void) | undefined
  /** How many beside each other. */
  months?: number | undefined
  defaultMonth?: Date | undefined
  onMonthChange?: ((month: Date) => void) | undefined
  marks?: readonly DayMark[] | undefined
  disabled?: boolean | undefined
  locale?: string | undefined
}

/** The names of `DatePicker`, so that both have one look. */
const CLASSES = {
  root: 'dw-date-calendar dw-days',
  months: 'dw-days-months',
  month: 'dw-date-month dw-days-month',
  month_caption: 'dw-date-caption dw-days-caption',
  caption_label: 'dw-date-title',
  button_previous: 'dw-date-previous dw-days-turn',
  button_next: 'dw-date-next dw-days-turn',
  month_grid: 'dw-date-grid',
  weekdays: 'dw-date-weekdays',
  weekday: 'dw-date-weekday',
  weeks: 'dw-date-weeks',
  week: 'dw-date-week',
  day: 'dw-date-day dw-days-day',
  day_button: 'dw-date-button',
  today: 'dw-date-today',
  selected: 'dw-date-selected',
  disabled: 'dw-date-disabled',
  hidden: 'dw-date-hidden',
  outside: 'dw-date-outside',
  focused: 'dw-date-focused',
}
const RANGE_CLASSES = {
  ...CLASSES,
  selected: 'dw-days-chosen',
  range_start: 'dw-date-selected dw-days-end',
  range_middle: 'dw-days-between',
  range_end: 'dw-date-selected dw-days-end',
}

/** Each once, however often it is given. */
export const distinct = (marks: readonly DayMark[]) => [
  ...new Map(marks.map((mark) => [`${mark.label} ${mark.color}`, mark])).values(),
]

const POINTED = { pointed: 'dw-days-pointed' }

const Marks = createContext<ReadonlyMap<string, readonly DayMark[]>>(new Map())
/** More would touch each other. The words have all of them. */
const MOST = 4

export const MarkDot = ({ color = 'accent' }: { color?: Tone | undefined }) => (
  <i className="dw-days-mark" style={{ color: cssColor(color) }} />
)

function DayButton({ day, modifiers, children, onKeyDown, ...rest }: DayButtonProps) {
  const marks = useContext(Marks).get(isoOf(day.date)) ?? []
  const button = useRef<HTMLButtonElement>(null)
  const focused = Boolean(modifiers.focused)
  useEffect(() => {
    if (focused) button.current?.focus()
  }, [focused])
  return (
    <button
      {...rest}
      ref={button}
      type="button"
      onKeyDown={(event) => {
        // With one of these an arrow belongs to the browser, such as the one that goes back.
        if (!(event.altKey || event.ctrlKey || event.metaKey)) onKeyDown?.(event)
      }}
    >
      {children}
      {marks.length > 0 ? (
        <span className="dw-days-marks" aria-hidden="true">
          {marks.slice(0, MOST).map(({ label, color }) => (
            <MarkDot key={`${label} ${color}`} color={color} />
          ))}
        </span>
      ) : null}
    </button>
  )
}

const PARTS = {
  Chevron: ({ orientation }: { orientation?: 'up' | 'down' | 'left' | 'right' }) => (
    <Icon name={orientation ?? 'right'} />
  ),
  DayButton,
  // Browsers write the same date a little differently, and what a server wrote is right as well.
  Weekday: (props: ComponentProps<'th'>) => <th {...props} suppressHydrationWarning />,
  CaptionLabel: (props: ComponentProps<'span'>) => <span {...props} suppressHydrationWarning />,
}

const monthOf = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1)
const isBetween = (date: Date, from: Date, count: number) =>
  date >= from && date < new Date(from.getFullYear(), from.getMonth() + count, 1)

/** The nearest day that can be chosen. */
const within = (date: Date, first: Date | null, last: Date | null) => {
  if (first && date < first) return first
  return last && date > last ? last : date
}

/** The months themselves, for `Calendar` and `DateRangeField`. */
export function Days({
  chosen,
  range,
  pending = false,
  pointed,
  onPick,
  onPoint,
  months = 1,
  defaultMonth,
  onMonthChange,
  marks,
  min,
  max,
  disabledDates,
  disabled = false,
  locale,
  previousMonthLabel = 'Previous month',
  nextMonthLabel = 'Next month',
  todayLabel = 'Today',
  selectedLabel = 'selected',
  firstLabel = 'first day',
  lastLabel = 'last day',
}: DaysProps) {
  // A server does not know which day it is for the visitor.
  const live = useLive()
  const language = useLocale(locale)
  const intl = useMemo(() => intlFor(language), [language])
  const first = dayOf(min)
  const last = dayOf(max)

  const [turned, setTurned] = useState(() => dayOf(defaultMonth) ?? chosen?.[0])
  const shown = turned ?? (live ? within(new Date(), first, last) : null)
  const month = shown && monthOf(shown)

  // A choice made elsewhere, such as with a shortcut, is brought into view.
  const choice = pending ? '' : isoOf(chosen?.[0])
  const [seen, setSeen] = useState(choice)
  if (choice !== seen) {
    setSeen(choice)
    if (chosen && choice && month && !isBetween(chosen[0], month, months)) setTurned(chosen[0])
  }

  const byDay = useMemo(() => {
    const all = new Map<string, DayMark[]>()
    for (const mark of marks ?? []) {
      const iso = isoOf(dayOf(mark.date))
      if (iso) all.set(iso, distinct([...(all.get(iso) ?? []), mark]))
    }
    return all
  }, [marks])

  if (!month) return <div className="dw-days dw-days-wait" />

  const blocked: Matcher[] = disabled ? [true] : []
  if (first) blocked.push({ before: first })
  if (last) blocked.push({ after: last })
  if (typeof disabledDates === 'function') blocked.push(disabledDates)
  else if (disabledDates) blocked.push([...disabledDates])

  const selection = range
    ? ({
        mode: 'range',
        selected: chosen ? { from: chosen[0], to: chosen[1] } : undefined,
        classNames: RANGE_CLASSES,
      } as const)
    : ({ mode: 'single', selected: chosen?.[0], classNames: CLASSES } as const)

  return (
    <Marks value={byDay}>
      <DayPicker
        {...selection}
        // Which days are chosen is decided by whoever uses this.
        onSelect={(_: unknown, day: Date) => onPick(toLocalDay(day))}
        onDayFocus={(day) => onPoint?.(toLocalDay(day))}
        onDayMouseEnter={(day) => onPoint?.(toLocalDay(day))}
        data-pending={pending || undefined}
        modifiers={{ pointed: pointed ?? false }}
        modifiersClassNames={POINTED}
        month={month}
        onMonthChange={(next) => {
          setTurned(next)
          onMonthChange?.(next)
        }}
        numberOfMonths={months}
        {...(live ? null : { today: new Date(0) })}
        {...(first ? { startMonth: first } : null)}
        {...(last ? { endMonth: last } : null)}
        disabled={blocked}
        disableNavigation={disabled}
        components={PARTS}
        navLayout="around"
        fixedWeeks
        lang={intl.code}
        {...(intl.direction ? { dir: intl.direction } : null)}
        weekStartsOn={intl.weekStartsOn}
        formatters={{
          formatCaption: intl.month,
          formatDay: intl.day,
          formatWeekdayName: intl.weekday,
        }}
        labels={{
          labelGrid: intl.month,
          labelWeekday: intl.longWeekday,
          labelPrevious: () => previousMonthLabel,
          labelNext: () => nextMonthLabel,
          labelDayButton: (day, { today, selected, range_start, range_end }) =>
            [
              today && live ? todayLabel : '',
              intl.full(day),
              range_start && !range_end ? firstLabel : '',
              range_end && !range_start ? lastLabel : '',
              selected && Boolean(range_start) === Boolean(range_end) ? selectedLabel : '',
              ...(byDay.get(isoOf(day)) ?? []).map(({ label }) => label),
            ]
              .filter(Boolean)
              .join(', '),
        }}
      />
    </Marks>
  )
}
