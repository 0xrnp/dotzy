import { Field } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useEffect, useId, useMemo, useRef } from 'react'
import { DatePicker } from '../date-picker'
import { toIsoDay, weekStart } from '../date-picker/dates'
import { checks } from '../field/checks'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { NumberField } from '../number-field'
import { Select, type SelectOption } from '../select'
import { Toggle } from '../toggle'
import { Wire } from '../wire'
import { ENGLISH, type RecurrenceFieldLabels } from './labels'
import {
  daysOf,
  type Recurrence,
  type RecurrenceDay,
  type RecurrenceUnit,
  type Rule,
  readDay,
  readRule,
  toLocalDate,
  WEEKDAYS,
  type Weekday,
} from './rule'
import './recurrence-field.css'

export interface RecurrenceFieldProps
  extends Omit<
    ComponentProps<'div'>,
    'className' | 'children' | 'defaultValue' | 'role' | 'aria-label' | 'aria-labelledby'
  > {
  className?: string | undefined
  /** Names all parts together. */
  label: ReactNode
  /** A rule as plain JSON, or `null` for what does not repeat. `nextDates` and `toRRule` read it. */
  value?: Recurrence | null | undefined
  defaultValue?: Recurrence | null | undefined
  onValueChange?: ((value: Recurrence | null) => void) | undefined
  /**
   * The first day, when the page asks for it elsewhere, such as with the time of a meeting. It
   * replaces the `start` of the value, and the field does not ask for it.
   */
  start?: Date | undefined
  /** How many dates are listed under it. With 0 there is no list. */
  nextCount?: number | undefined
  /** The list begins with this day, such as today for a rule that is years old. Its start if left out. */
  nextFrom?: Date | undefined
  /** How days and dates are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits the rule as JSON under this name, or an empty text. */
  name?: string | undefined
  /** Id of the form it belongs to, when it stands outside of it. */
  form?: string | undefined
  labels?: Partial<RecurrenceFieldLabels> | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const UNITS = ['day', 'week', 'month', 'year'] as const
/** What a new end says, until someone changes it. */
const TIMES = 10

const isoOf = (day: number) => toIsoDay(toLocalDate(day))
/** A day with this name, in local time as every date that is written here. 4 January 1970 was a Sunday. */
const sample = (day: Weekday) => toLocalDate(3 + WEEKDAYS.indexOf(day))

/** Words from `Intl`. Of names only the name, without what some languages write around it. */
function writeIn(locale: string | undefined) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory' })
  const part = (options: Intl.DateTimeFormatOptions, type: 'weekday' | 'month') => {
    const written = format(options)
    return (date: Date) =>
      written.formatToParts(date).find((one) => one.type === type)?.value ?? written.format(date)
  }
  const short = part({ weekday: 'short' }, 'weekday')
  const narrow = part({ weekday: 'narrow' }, 'weekday')
  const first = WEEKDAYS.indexOf(weekdayAt(weekStart(format({}).resolvedOptions().locale)))
  return {
    weekday: part({ weekday: 'long' }, 'weekday'),
    shortWeekday: (date: Date) => (short(date).length > 4 ? narrow(date) : short(date)),
    month: part({ month: 'long' }, 'month'),
    dayAndMonth: format({ day: 'numeric', month: 'long' }),
    long: format({ dateStyle: 'long' }),
    next: format({ weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }),
    number: new Intl.NumberFormat(locale),
    list: new Intl.ListFormat(locale, { type: 'conjunction' }),
    /** In the order in which the visitor's week goes. */
    week: [...WEEKDAYS.slice(first), ...WEEKDAYS.slice(0, first)],
  }
}
const weekdayAt = (index: number): Weekday => WEEKDAYS[index] ?? 'MO'

/** Only what the unit needs, and nothing that was left out. */
function tidy(value: Recurrence): Recurrence {
  const { start, every, unit, weekdays, weekStart: first, month, on, end } = value
  return {
    start,
    every,
    unit,
    ...(unit === 'week' && weekdays ? { weekdays } : null),
    ...(unit === 'week' && first && first !== 'MO' ? { weekStart: first } : null),
    ...(unit === 'year' && month ? { month } : null),
    ...((unit === 'month' || unit === 'year') && on ? { on } : null),
    ...(end ? { end } : null),
  }
}

/** The choice between a date, the last day and the weekdays, as the value of a select. */
const placeOf = (on: RecurrenceDay) =>
  'nth' in on ? (`${on.nth}` as const) : on.day < 0 ? 'last-day' : 'day'

/** How often something happens, such as every second Tuesday until June. */
export function RecurrenceField({
  label,
  className,
  value,
  defaultValue = null,
  onValueChange,
  start,
  nextCount = 4,
  nextFrom,
  locale,
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  form,
  labels,
  ...rest
}: RecurrenceFieldProps) {
  const words = { ...ENGLISH, ...labels }
  const language = useLocale(locale)
  const written = useMemo(() => writeIn(language), [language])
  const [held, setHeld, ref] = useHeld(value, defaultValue)
  const given = start && Number.isFinite(start.getTime()) ? toIsoDay(start) : undefined
  const current = held && given ? { ...held, start: given } : held
  const rule = readRule(current)
  const text = rule && current ? JSON.stringify(tidy(current)) : ''
  const { input, changed } = useTell(text)
  const parts = useRef<HTMLDivElement>(null)

  const change = (next: Recurrence | null) => {
    const clean = next && tidy(next)
    changed()
    setHeld(clean)
    onValueChange?.(clean)
  }
  const edit = (part: Partial<Recurrence>) => {
    if (current && rule) change({ ...current, every: rule.every, ...part })
  }
  const chooseUnit = (unit: RecurrenceUnit | 'never') => {
    if (unit === 'never') return change(null)
    const first = unit === 'week' ? { weekStart: written.week[0] } : null
    if (rule) edit({ unit, ...first })
    else change({ start: given ?? toIsoDay(new Date()), every: 1, unit, ...first })
  }

  const happens = rule !== null && daysOf(rule, rule.start, 1).length > 0
  const problem = () => {
    if (!rule || happens) return undefined
    if (rule.unit === 'week' && rule.weekdays.length === 0) return words.noWeekdays
    return rule.until !== undefined && rule.until < rule.start ? words.endsEarly : words.impossible
  }
  const wrong = problem()
  const check = useRef(wrong)
  useEffect(() => {
    check.current = wrong
  })
  useEffect(() => {
    const control = input.current
    if (!control) return
    checks.set(control, () => check.current)
    return () => {
      checks.delete(control)
    }
  }, [input])

  const id = useId()
  const labelId = `${id}label`
  const requiredId = `${id}required`
  const sentenceId = `${id}sentence`
  const nextId = `${id}next`
  const messagesId = `${id}messages`
  const message = disabled ? undefined : error || wrong

  const units: SelectOption<RecurrenceUnit | 'never'>[] = UNITS.map((unit) => ({
    value: unit,
    label: words.units[unit],
  }))
  // What has to be chosen cannot be taken back.
  if (!required) units.unshift({ value: 'never', label: words.never })

  const count = (
    name: string,
    value: number,
    max: number,
    set: (n: number) => void,
    key?: string,
  ) => (
    <NumberField
      key={key}
      label={name}
      value={value}
      min={1}
      max={max}
      // While it is empty, the rule keeps the number that it had.
      onValueChange={(next) => {
        if (next !== null && Number.isInteger(next) && next >= 1 && next <= max) set(next)
      }}
      locale={locale}
      disabled={disabled}
      decrementLabel={words.decrease(name)}
      incrementLabel={words.increase(name)}
    />
  )
  const day = (name: string, at: number, min: Date | undefined, set: (day: string) => void) => (
    <DatePicker
      label={name}
      value={toLocalDate(at)}
      min={min}
      onValueChange={(next) => next && set(toIsoDay(next))}
      locale={locale}
      disabled={disabled}
      placeholder={words.pickDate}
      previousMonthLabel={words.previousMonth}
      nextMonthLabel={words.nextMonth}
      todayLabel={words.today}
      selectedLabel={words.selected}
    />
  )

  const inWeek = ({ weekdays }: Rule) => (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset has a border and a width of its own
    <div role="group" aria-labelledby={`${id}weekdays`} className="dz-recurrence-week">
      <span id={`${id}weekdays`} className="dz-field-label">
        {words.weekdays}
      </span>
      <div className="dz-recurrence-days">
        {written.week.map((one) => (
          <Toggle
            key={one}
            aria-label={written.weekday(sample(one))}
            pressed={weekdays.includes(one)}
            disabled={disabled}
            onPressedChange={(on) =>
              edit({ weekdays: on ? [...weekdays, one] : weekdays.filter((day) => day !== one) })
            }
          >
            {written.shortWeekday(sample(one))}
          </Toggle>
        ))}
      </div>
    </div>
  )

  const inMonth = (rule: Rule) => {
    const { on } = rule
    const weekday = 'nth' in on ? on.weekday : weekdayAt(toLocalDate(rule.start).getDay())
    return (
      <div className="dz-recurrence-row">
        {rule.unit === 'year' ? (
          <Select
            label={words.month}
            options={Array.from({ length: 12 }, (_, month) => ({
              value: String(month + 1),
              label: written.month(new Date(2024, month, 1)),
            }))}
            value={String(rule.month)}
            onValueChange={(month) => edit({ month: Number(month) })}
            disabled={disabled}
          />
        ) : null}
        <Select
          label={words.on}
          options={[
            { value: 'day', label: words.day },
            { value: 'last-day', label: words.lastDay },
            { value: '1', label: words.first },
            { value: '2', label: words.second },
            { value: '3', label: words.third },
            { value: '4', label: words.fourth },
            { value: '-1', label: words.last },
          ]}
          value={placeOf(on)}
          onValueChange={(place) => {
            if (place === 'day') edit({ on: { day: toLocalDate(rule.start).getDate() } })
            else if (place === 'last-day') edit({ on: { day: -1 } })
            else edit({ on: { nth: Number(place) as 1 | 2 | 3 | 4 | -1, weekday } })
          }}
          disabled={disabled}
        />
        {'nth' in on ? (
          <Select
            label={words.weekday}
            options={written.week.map((one) => ({
              value: one,
              label: written.weekday(sample(one)),
            }))}
            value={on.weekday}
            onValueChange={(next) => edit({ on: { nth: on.nth, weekday: next } })}
            disabled={disabled}
          />
        ) : on.day > 0 ? (
          count(words.dayOfMonth, on.day, 31, (next) => edit({ on: { day: next } }))
        ) : null}
      </div>
    )
  }

  const chooseEnd = (rule: Rule, end: 'never' | 'until' | 'times') => {
    if (end === 'never') return edit({ end: undefined })
    if (end === 'times') return edit({ end: { times: TIMES } })
    // So that it ends where it would after so many times.
    const { start, every, unit, weekdays, weekStart, month, on } = rule
    const days = daysOf({ start, every, unit, weekdays, weekStart, month, on }, start, TIMES)
    edit({ end: { until: isoOf(days.at(-1) ?? start) } })
  }
  const bounds = (rule: Rule) => (
    <div className="dz-recurrence-row">
      {given ? null : day(words.starts, rule.start, undefined, (start) => edit({ start }))}
      <Select
        label={words.ends}
        options={[
          { value: 'never', label: words.endsNever },
          { value: 'until', label: words.endsOn },
          { value: 'times', label: words.endsAfter },
        ]}
        value={rule.until !== undefined ? 'until' : rule.times !== undefined ? 'times' : 'never'}
        onValueChange={(end) => chooseEnd(rule, end)}
        disabled={disabled}
      />
      {rule.until !== undefined
        ? day(words.until, rule.until, toLocalDate(rule.start), (until) => edit({ end: { until } }))
        : rule.times !== undefined
          ? count(words.times, rule.times, 9999, (times) => edit({ end: { times } }))
          : null}
    </div>
  )

  const sentence = (rule: Rule) => {
    const { on, month, unit, times, until } = rule
    // In a leap year, so that 29 February is one.
    const date = 'day' in on && on.day > 0 ? new Date(2024, month - 1, on.day) : undefined
    return words.sentence({
      unit,
      every: rule.every,
      number: written.number.format(rule.every),
      weekdays: written.list.format(
        written.week
          .filter((one) => rule.weekdays.includes(one))
          .map((one) => written.weekday(sample(one))),
      ),
      on:
        'nth' in on
          ? { nth: on.nth, weekday: written.weekday(sample(on.weekday)) }
          : date
            ? {
                date:
                  unit === 'year'
                    ? written.dayAndMonth.format(date)
                    : written.number.format(on.day),
              }
            : 'last',
      month: written.month(new Date(2024, month - 1, 1)),
      skips:
        'day' in on &&
        ((unit === 'month' && on.day > 28) || (unit === 'year' && month === 2 && on.day === 29)),
      start: written.long.format(toLocalDate(rule.start)),
      end:
        until !== undefined
          ? { until: written.long.format(toLocalDate(until)) }
          : times !== undefined
            ? { times: written.number.format(times), once: times === 1 }
            : null,
    })
  }
  const from = nextFrom && readDay(toIsoDay(nextFrom))
  const next = rule && happens && nextCount > 0 ? daysOf(rule, from ?? rule.start, nextCount) : null

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-recurrence ${className}` : 'dz-field dz-recurrence'}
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
        aria-describedby={joined(
          required && requiredId,
          rule && sentenceId,
          (description || message) && messagesId,
        )}
      >
        <div ref={parts} className="dz-recurrence-parts">
          {/* First, because a form goes to the first of these in a field. The dates have some too. */}
          <HeldInput
            ref={input}
            name={name}
            form={form}
            disabled={disabled}
            required={required}
            value={text}
            onFocus={() => parts.current?.querySelector('button')?.focus()}
          />
          <div className="dz-recurrence-row">
            <Select
              label={words.repeats}
              options={units}
              value={rule?.unit ?? null}
              placeholder={words.never}
              onValueChange={chooseUnit}
              disabled={disabled}
            />
            {rule
              ? count(words.apart[rule.unit], rule.every, 999, (every) => edit({ every }), 'every')
              : null}
          </div>
          {rule?.unit === 'week' ? inWeek(rule) : null}
          {rule?.unit === 'month' || rule?.unit === 'year' ? inMonth(rule) : null}
          {rule ? bounds(rule) : null}
        </div>
      </div>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : rule ? 'lit' : 'idle'}
        options={WIRE}
      />
      {/* Servers and browsers know different versions of the languages, and write other spaces. */}
      <p id={sentenceId} role="status" className="dz-recurrence-sentence" suppressHydrationWarning>
        {rule && happens ? sentence(rule) : null}
      </p>
      {next && next.length > 0 ? (
        <div className="dz-recurrence-next">
          <span id={nextId}>{words.next}</span>
          <ol aria-labelledby={nextId}>
            {next.map((day) => (
              <li key={day}>
                <time dateTime={isoOf(day)} suppressHydrationWarning>
                  {written.next.format(toLocalDate(day))}
                </time>
              </li>
            ))}
          </ol>
        </div>
      ) : next ? (
        <div className="dz-recurrence-next">{words.over}</div>
      ) : null}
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
