import { Field } from '@base-ui/react/field'
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { useNow, useZone } from '../dot-display/time'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Menu } from '../menu'
import type { Weekday } from '../recurrence-field/rule'
import { TimeField } from '../time-field'
import { Wire } from '../wire'
import {
  clockAt,
  DAY,
  DAYS,
  givenOn,
  isOvernight,
  isWholeDay,
  minutesOf,
  namesIn,
  overlap,
  readTime,
  spansOn,
  timeAt,
  type WeekHoursValue,
  type WeekHoursWords,
  type WeekSpan,
  WORDS,
} from './hours'
import './week-hours.css'

/** `day` is the name of a day, and `span` such as "09:00 to 17:00". */
export interface WeekHoursLabels extends WeekHoursWords {
  /** Names the time at which it opens. `place` is there when the day has several. */
  opens: (day: string, place: string | null) => string
  closes: (day: string, place: string | null) => string
  add: (day: string) => string
  remove: (day: string, span: string | null) => string
  /** Names the button with the menu of a day. */
  more: (day: string) => string
  copyToAll: string
  /** Gets the names of Monday and Friday. */
  copyToWorkdays: (first: string, last: string) => string
  openAllDay: string
  close: string
  copiedToAll: (day: string) => string
  copiedToWorkdays: (day: string, first: string, last: string) => string
  removed: (day: string, span: string | null) => string
  dayClosed: (day: string) => string
  dayOpen: (day: string) => string
  undo: string
  undone: string
  /** Under a span that ends on the next day. */
  until: (time: string, day: string) => string
  wholeDay: string
  /** `day` is there when the other span belongs to another day. */
  overlaps: (span: string, day: string | null) => string
  incomplete: string
  today: string
  chooseTime: string
  hour: string
  minute: string
}

export interface WeekHoursProps
  extends Omit<
    ComponentProps<'div'>,
    'className' | 'children' | 'defaultValue' | 'role' | 'aria-label' | 'aria-labelledby'
  > {
  className?: string | undefined
  label: ReactNode
  /**
   * For each weekday a list of `{ from: '09:00', to: '17:00' }`, by the names `MO` to `SU`, and an
   * empty list for a closed day. An end that is not later than the start is on the next day, so
   * 22:00 to 02:00 on a Friday ends on Saturday, and 00:00 to 00:00 is a whole day.
   */
  value?: WeekHoursValue | undefined
  defaultValue?: WeekHoursValue | undefined
  /** Called with all seven days, each from its earliest span on. One without both times is left out. */
  onValueChange?: ((value: Record<Weekday, WeekSpan[]>) => void) | undefined
  /** Draws a table to read, as on the website of a shop, with today marked. */
  readOnly?: boolean | undefined
  /** Where it is, such as `Asia/Kolkata`. Only decides which day is today when `readOnly`. */
  timeZone?: string | undefined
  /** In minutes, for all times. */
  step?: number | undefined
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  /** Has to be open at some time. */
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits the hours as JSON under this name. */
  name?: string | undefined
  /** Id of the form it belongs to, when it stands outside of it. */
  form?: string | undefined
  /** How days and times are written, and the day on which the week begins. That of the page if left out. */
  locale?: string | undefined
  labels?: Partial<WeekHoursLabels> | undefined
}

const at = (place: string | null) => (place ? `, ${place}` : '')
const LABELS: WeekHoursLabels = {
  ...WORDS,
  closed: 'Closed',
  allDay: 'All day',
  opens: (day, place) => `${day}, opens${at(place)}`,
  closes: (day, place) => `${day}, closes${at(place)}`,
  add: (day) => `Add hours on ${day}`,
  remove: (day, span) => `Remove ${span ?? 'the empty hours'} on ${day}`,
  more: (day) => `Copy or change ${day}`,
  copyToAll: 'Copy to all days',
  copyToWorkdays: (first, last) => `Copy to ${first} to ${last}`,
  openAllDay: 'Open all day',
  close: 'Closed on this day',
  copiedToAll: (day) => `${day} copied to all days.`,
  copiedToWorkdays: (day, first, last) => `${day} copied to ${first} to ${last}.`,
  removed: (day, span) => `${span ?? 'Empty hours'} removed on ${day}.`,
  dayClosed: (day) => `${day} is closed.`,
  dayOpen: (day) => `${day} is open all day.`,
  undo: 'Undo',
  undone: 'Taken back.',
  until: (time, day) => `Until ${time} on ${day}`,
  wholeDay: 'Open all day',
  overlaps: (span, day) => `Overlaps with ${span}${day ? ` on ${day}` : ''}.`,
  incomplete: 'Fill in both times.',
  today: 'today',
  chooseTime: 'Choose a time',
  hour: 'Hour',
  minute: 'Minute',
}
const WIRE = { sag: 4, every: 70, still: true } as const
const NOTHING: WeekHoursValue = {}
/** What a day opens with until someone changes it. */
const USUAL = { from: '09:00', to: '17:00' }
/** A second span starts an hour after the first, and is this long. */
const BREAK = 60
const LONG = 240

interface Row {
  /** Stays with the span while others come and go. */
  id: number
  day: Weekday
  from: string | null
  to: string | null
}

const isWhole = (row: Row): row is Row & WeekSpan => row.from !== null && row.to !== null
const nextId = (rows: readonly Row[]) => rows.reduce((most, { id }) => Math.max(most, id + 1), 0)
const rowsOf = (value: WeekHoursValue, ids: readonly Row[] = []): Row[] => {
  const free = nextId(ids)
  return DAYS.flatMap((day) =>
    givenOn(value, day).map((span) => ({
      day,
      from: readTime(span?.from),
      to: readTime(span?.to),
    })),
  ).map((row, i) => ({ ...row, id: ids[i]?.id ?? free + i }))
}
function plain(rows: readonly Row[]): Record<Weekday, WeekSpan[]> {
  const given: Partial<Record<Weekday, WeekSpan[]>> = {}
  for (const row of rows) {
    if (isWhole(row)) given[row.day] = [...(given[row.day] ?? []), { from: row.from, to: row.to }]
  }
  return Object.fromEntries(DAYS.map((day) => [day, spansOn(given, day)])) as Record<
    Weekday,
    WeekSpan[]
  >
}

/** The opening times of a week. */
export function WeekHours({ readOnly = false, value, defaultValue, ...props }: WeekHoursProps) {
  return readOnly ? (
    <Hours {...props} value={value ?? defaultValue ?? NOTHING} />
  ) : (
    <Editor {...props} value={value} defaultValue={defaultValue ?? NOTHING} />
  )
}

function useWords(locale: string | undefined, labels: Partial<WeekHoursLabels> | undefined) {
  const language = useLocale(locale)
  const words = { ...LABELS, ...labels }
  const { to, nextDay, allDay, closed } = words
  const names = useMemo(
    () => namesIn(language, { to, nextDay, allDay, closed }),
    [language, to, nextDay, allDay, closed],
  )
  const count = useMemo(() => new Intl.NumberFormat(language), [language])
  return { words, names, count }
}

function Hours({
  label,
  className,
  value = NOTHING,
  timeZone,
  description,
  error,
  name,
  form,
  locale,
  labels,
  onValueChange: _onValueChange,
  defaultValue: _defaultValue,
  step: _step,
  disabled: _disabled,
  required: _required,
  requiredLabel: _requiredLabel,
  ...rest
}: Omit<WeekHoursProps, 'readOnly'>) {
  const { words, names } = useWords(locale, labels)
  const zone = useZone('WeekHours', timeZone)
  const id = useId()
  // A server does not know the time of the visitor, so nothing is marked until scripts run.
  const now = useNow(false)
  const today = now === null ? undefined : clockAt(new Date(now * 1000), zone)?.day
  return (
    <Field.Root
      className={className ? `dz-field dz-week-hours ${className}` : 'dz-field dz-week-hours'}
      invalid={Boolean(error)}
    >
      <Head>
        <span id={id} className="dz-field-label">
          {label}
        </span>
      </Head>
      <div {...rest}>
        <table aria-labelledby={id} className="dz-week-hours-table">
          <tbody>
            {names.week.map((day) => {
              const spans = spansOn(value, day)
              return (
                <tr key={day} aria-current={day === today ? 'date' : undefined}>
                  <th scope="row">
                    <span suppressHydrationWarning>{names.long(day)}</span>
                    {day === today ? (
                      <span className="dz-week-hours-today"> {words.today}</span>
                    ) : null}
                  </th>
                  <td data-closed={spans.length === 0 || undefined}>
                    {spans.length === 0
                      ? words.closed
                      : spans.map((span) => (
                          <div key={`${span.from} ${span.to}`}>
                            {/* A page that reads the other way must not turn AM and PM around. */}
                            <bdi suppressHydrationWarning>{names.span(span)}</bdi>
                          </div>
                        ))}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {name ? (
        <input type="hidden" name={name} form={form} value={JSON.stringify(plain(rowsOf(value)))} />
      ) : null}
      {description || error ? (
        <Messages description={description} message={error || undefined} />
      ) : null}
    </Field.Root>
  )
}

function Editor({
  label,
  className,
  value,
  defaultValue = NOTHING,
  onValueChange,
  timeZone: _timeZone,
  step,
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  form,
  locale,
  labels,
  ...rest
}: Omit<WeekHoursProps, 'readOnly'>) {
  const { words, names, count } = useWords(locale, labels)
  const [kept, setKept, ref] = useHeld<Row[]>(undefined, rowsOf(value ?? defaultValue))
  // Spans that are not filled in yet are only here. All others are as the page has them.
  const same =
    value === undefined || JSON.stringify(plain(kept)) === JSON.stringify(plain(rowsOf(value)))
  const rows = same ? kept : rowsOf(value, kept)
  const hours = plain(rows)
  const isOpen = rows.some(isWhole)
  const text = isOpen || !required ? JSON.stringify(hours) : ''
  const { input, changed } = useTell(text)
  const box = useRef<HTMLDivElement>(null)
  /** What was done, and the spans from before it. */
  const [news, setNews] = useState<{ text: string; day: Weekday; before: Row[] | null } | null>(
    null,
  )
  /** The span with the cursor. `quiet` while what is wrong there may still be typed right. */
  const [here, setHere] = useState<{ id: number; quiet: boolean } | null>(null)
  /** What takes the focus once it is there. */
  const goal = useRef<string | null>(null)
  useReset(box, () => setNews(null))
  useEffect(() => {
    const place = goal.current && box.current?.querySelector<HTMLElement>(goal.current)
    if (!place) return
    goal.current = null
    place.focus()
  })

  const change = (
    next: Row[],
    said: { text: string; day: Weekday; before: Row[] | null } | null,
  ) => {
    setKept(next)
    setNews(said)
    const now = plain(next)
    if (JSON.stringify(now) === JSON.stringify(hours)) return
    changed()
    onValueChange?.(now)
  }
  const on = (day: Weekday) => rows.filter((row) => row.day === day)
  const spanOf = (row: Row) => (isWhole(row) ? names.span(row) : null)

  const add = (day: Weekday) => {
    const ends = on(day).filter(isWhole)
    const over = ends.some(isOvernight)
    const start = Math.max(0, ...ends.map(({ to }) => minutesOf(to))) + BREAK
    const span =
      on(day).length === 0
        ? USUAL
        : over || start > DAY - 2 * BREAK
          ? { from: null, to: null }
          : { from: timeAt(start), to: timeAt(Math.min(start + LONG, DAY)) }
    const id = nextId(rows)
    goal.current = `[data-span="${id}"] input`
    change([...rows, { id, day, ...span }], null)
  }
  const remove = (row: Row) => {
    const around = on(row.day)
    const i = around.indexOf(row)
    // To what takes its place, or to the one before, or to where the next one is made.
    const next = around[i + 1] ?? around[i - 1]
    goal.current = next
      ? `[data-span="${next.id}"] [data-part="remove"]`
      : `[data-day="${row.day}"] [data-part="add"]`
    const text = words.removed(names.long(row.day), spanOf(row))
    change(
      rows.filter((one) => one !== row),
      { text, day: row.day, before: rows },
    )
  }
  const fill = (
    day: Weekday,
    days: readonly Weekday[],
    spans: readonly Omit<Row, 'id' | 'day'>[],
    text: string,
  ) => {
    const free = nextId(rows)
    const made = days.flatMap((one) => spans.map(({ from, to }) => ({ day: one, from, to })))
    change(
      [
        ...rows.filter((row) => !days.includes(row.day)),
        ...made.map((row, i) => ({ ...row, id: free + i })),
      ],
      { text, day, before: rows },
    )
  }

  const wrongIn = (row: Row, i: number) => {
    if (!isWhole(row)) return words.incomplete
    const other = rows.find((one, j) => j < i && isWhole(one) && overlap(one, row))
    if (!other) return undefined
    return words.overlaps(spanOf(other) ?? '', other.day === row.day ? null : names.long(other.day))
  }
  const wrong = new Map(rows.map((row, i) => [row.id, wrongIn(row, i)]))
  const nextDay = (day: Weekday) => names.long(DAYS[(DAYS.indexOf(day) + 1) % 7] ?? 'MO')

  const spanRow = (row: Row, i: number, all: readonly Row[]) => {
    const day = names.long(row.day)
    const place = all.length > 1 ? count.format(i + 1) : null
    const problem = wrong.get(row.id)
    const message = disabled || (here?.id === row.id && here.quiet) ? undefined : problem
    const time = (part: 'from' | 'to', label: string) => (
      <TimeField
        className="dz-week-hours-time"
        label={label}
        value={row[part]}
        step={step}
        disabled={disabled}
        // It is said once for both, below. Here a form finds it, with the way to this time.
        error={part === 'from' || row.from !== null ? message : undefined}
        openLabel={words.chooseTime}
        hourLabel={words.hour}
        minuteLabel={words.minute}
        onValueChange={(next) =>
          change(
            rows.map((one) => (one.id === row.id ? { ...one, [part]: next } : one)),
            null,
          )
        }
      />
    )
    const note = !isWhole(row)
      ? null
      : isWholeDay(row)
        ? words.wholeDay
        : isOvernight(row)
          ? words.until(names.time(row.to), nextDay(row.day))
          : null
    return (
      <li
        key={row.id}
        data-span={row.id}
        className="dz-week-hours-span"
        onFocus={() =>
          setHere((now) => (now?.id === row.id ? now : { id: row.id, quiet: !problem }))
        }
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setHere(null)
        }}
      >
        {time('from', words.opens(day, place))}
        <span aria-hidden="true" className="dz-week-hours-dash" />
        {time('to', words.closes(day, place))}
        {disabled ? null : (
          <button
            type="button"
            data-part="remove"
            className="dz-week-hours-button"
            aria-label={words.remove(day, spanOf(row))}
            suppressHydrationWarning
            onClick={() => remove(row)}
          >
            <Icon name="close" />
          </button>
        )}
        <div aria-live="polite" className="dz-week-hours-notes">
          {message ? <div className="dz-week-hours-wrong">{message}</div> : null}
          {note ? <div suppressHydrationWarning>{note}</div> : null}
        </div>
      </li>
    )
  }

  const dayRow = (day: Weekday) => {
    const own = on(day)
    const long = names.long(day)
    const workdays = [names.long('MO'), names.long('FR')] as const
    return (
      <li key={day} data-day={day} className="dz-week-hours-day">
        <span className="dz-week-hours-name" suppressHydrationWarning>
          {long}
        </span>
        {own.length > 0 ? (
          <ul className="dz-week-hours-spans">{own.map(spanRow)}</ul>
        ) : (
          <span className="dz-week-hours-closed">{words.closed}</span>
        )}
        {disabled ? null : (
          <span className="dz-week-hours-tools">
            <button
              type="button"
              data-part="add"
              className="dz-week-hours-button"
              aria-label={words.add(long)}
              onClick={() => add(day)}
            >
              <Icon name="plus" />
            </button>
            <Menu
              align="end"
              trigger={
                <button
                  type="button"
                  data-part="more"
                  className="dz-week-hours-button"
                  aria-label={words.more(long)}
                >
                  <Icon name="more" />
                </button>
              }
              items={[
                {
                  label: words.copyToAll,
                  onSelect: () => fill(day, DAYS, own, words.copiedToAll(long)),
                },
                {
                  label: words.copyToWorkdays(...workdays),
                  onSelect: () =>
                    fill(day, DAYS.slice(0, 5), own, words.copiedToWorkdays(long, ...workdays)),
                },
                { separator: true },
                {
                  label: words.openAllDay,
                  onSelect: () =>
                    fill(day, [day], [{ from: '00:00', to: '00:00' }], words.dayOpen(long)),
                },
                {
                  label: words.close,
                  onSelect: () => fill(day, [day], [], words.dayClosed(long)),
                  disabled: own.length === 0,
                },
              ]}
            />
          </span>
        )}
      </li>
    )
  }

  const id = useId()
  const labelId = `${id}label`
  const messagesId = `${id}messages`
  const requiredId = `${id}required`
  const message = disabled ? undefined : error || undefined
  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-week-hours ${className}` : 'dz-field dz-week-hours'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <span id={labelId} className="dz-field-label">
          {label}
        </span>
      </Head>
      {/* biome-ignore lint/a11y/useSemanticElements: a fieldset has a border and a width of its own */}
      <div
        {...rest}
        role="group"
        aria-labelledby={labelId}
        aria-describedby={joined(required && requiredId, (description || message) && messagesId)}
      >
        <div ref={box} className="dz-week-hours-box">
          {/* First, because a form goes to the first of these in a field. The times have some too. */}
          <HeldInput
            ref={input}
            name={name}
            form={form}
            disabled={disabled}
            required={required}
            value={text}
            onFocus={() => box.current?.querySelector('button')?.focus()}
          />
          <ul className="dz-week-hours-days">{names.week.map(dayRow)}</ul>
          <div className="dz-week-hours-news">
            <span role="status" suppressHydrationWarning>
              {news?.text}
            </span>
            {news?.before ? (
              <Button
                variant="quiet"
                size="small"
                onClick={() => {
                  // This button goes away, so the day that it was about takes the focus.
                  goal.current = `[data-day="${news.day}"] [data-part="more"]`
                  change(news.before ?? [], { text: words.undone, day: news.day, before: null })
                }}
              >
                {words.undo}
              </Button>
            ) : null}
          </div>
        </div>
      </div>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : isOpen ? 'lit' : 'idle'}
        options={WIRE}
      />
      {required ? (
        <span id={requiredId} hidden>
          {requiredLabel ?? 'required'}
        </span>
      ) : null}
      <div id={messagesId}>
        <Messages description={description} message={message} />
      </div>
    </Field.Root>
  )
}
