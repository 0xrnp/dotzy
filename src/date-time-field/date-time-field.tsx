import { Field } from '@base-ui/react/field'
import { Popover } from '@base-ui/react/popover'
import {
  type ComponentProps,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Days } from '../calendar/days'
import { checks } from '../field/checks'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { clockOf, showsHalves } from '../time-field/clock'
import { Picker } from '../time-field/picker'
import { minutesOf, timeOf } from '../time-field/times'
import { Wire } from '../wire'
import {
  firstFrom,
  isSameDay,
  lastUpTo,
  momentOf,
  type Parts,
  partsOf,
  toIsoMinute,
} from './moments'
import '../date-picker/date-picker.css'
import '../time-field/time-field.css'
import './date-time-field.css'

export interface DateTimeFieldProps
  extends Omit<
    ComponentProps<'div'>,
    'className' | 'children' | 'defaultValue' | 'role' | 'aria-label' | 'aria-labelledby'
  > {
  className?: string | undefined
  /** Names both parts together. */
  label: ReactNode
  /** A moment, shown in local time. `null` until there is both a day and a time. */
  value?: Date | null | undefined
  defaultValue?: Date | null | undefined
  /** Called with a moment once both parts are there, and with `null` when one is taken away. */
  onValueChange?: ((value: Date | null) => void) | undefined
  /** The first moment that can be chosen. On its day, earlier times are wrong. */
  min?: Date | undefined
  /** The last moment that can be chosen. On its day, later times are wrong. */
  max?: Date | undefined
  /** In minutes, counted from midnight. */
  step?: number | undefined
  /** Days that cannot be chosen: a list, or a function that says so. */
  disabledDates?: readonly Date[] | ((date: Date) => boolean) | undefined
  /** How the day and the times are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  /** Adds a button that empties both parts. */
  clearable?: boolean | undefined
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits the moment as YYYY-MM-DDTHH:MM in local time under this name. */
  name?: string | undefined
  /** Id of the form it belongs to, when it stands outside of it. */
  form?: string | undefined
  /** Stands where the day will be. */
  placeholder?: string | undefined
  /** Names the button with the day. */
  dayLabel?: string | undefined
  /** Names the time. */
  timeLabel?: string | undefined
  /** Names the button beside the time, and what it opens. */
  openLabel?: string | undefined
  hourLabel?: string | undefined
  minuteLabel?: string | undefined
  clearLabel?: string | undefined
  previousMonthLabel?: string | undefined
  nextMonthLabel?: string | undefined
  todayLabel?: string | undefined
  selectedLabel?: string | undefined
  /** Said when only one of the two parts is filled in. It gets the other. */
  missingMessage?: ((missing: 'day' | 'time') => string) | undefined
  /** Said when the moment is outside `min` and `max`. It gets them in the visitor's form. */
  rangeMessage?: ((min: string | undefined, max: string | undefined) => string) | undefined
  stepMessage?: ((step: number) => string) | undefined
  /** Said on one of `disabledDates`. */
  dayMessage?: string | undefined
  /** Said of a time that the day does not have, because the clocks go forward over it. */
  skippedMessage?: ((time: string, day: string) => string) | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const
const NONE: Parts = { day: null, time: null }

function rangeWords(min: string | undefined, max: string | undefined) {
  if (min && max) return `Choose a time from ${min} to ${max}.`
  return min ? `Choose ${min} or later.` : `Choose ${max} or earlier.`
}
const missingWords = (missing: 'day' | 'time') =>
  missing === 'day' ? 'Choose a day as well.' : 'Choose a time as well.'
const skippedWords = (time: string, day: string) =>
  `There is no ${time} on ${day}, because the clocks go forward.`

const known = (date: Date | null) => (date && Number.isFinite(date.getTime()) ? date : null)

/** A day and a time, which are one value. */
export function DateTimeField({
  label,
  className,
  value,
  defaultValue = null,
  onValueChange,
  min,
  max,
  step: ownStep,
  disabledDates,
  locale,
  clearable = false,
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  form,
  placeholder = 'Pick a date',
  dayLabel = 'Day',
  timeLabel = 'Time',
  openLabel = 'Choose a time',
  hourLabel = 'Hour',
  minuteLabel = 'Minute',
  clearLabel = 'Clear',
  previousMonthLabel,
  nextMonthLabel,
  todayLabel,
  selectedLabel,
  missingMessage = missingWords,
  rangeMessage = rangeWords,
  stepMessage = (size) => `Use steps of ${size} minutes.`,
  dayMessage = 'Choose another day.',
  skippedMessage = skippedWords,
  onBlur,
  ...rest
}: DateTimeFieldProps) {
  const [held, setHeld, ref] = useHeld(value, defaultValue)
  const moment = known(held)
  /** What is filled in while it is not a moment yet, or none that exists. */
  const [draft, setDraft] = useState<Parts | null>(null)
  const [seen, setSeen] = useState(moment?.getTime())
  if (seen !== moment?.getTime()) {
    setSeen(moment?.getTime())
    if (moment) setDraft(null)
  }
  const { day, time } = moment ? partsOf(moment) : (draft ?? NONE)
  const text = moment ? toIsoMinute(moment) : ''
  const { input, changed } = useTell(text)

  /**
   * As in `Field`, nothing is said until it has been left once. When only a list has closed, the
   * other part may still come.
   */
  const [left, setLeft] = useState<'list' | 'field' | null>(null)
  const [open, setOpen] = useState<'day' | 'time' | null>(null)
  const [focused, setFocused] = useState(false)
  const parts = useRef<HTMLDivElement>(null)
  const timeGroup = useRef<HTMLDivElement>(null)
  const dayPopup = useRef<HTMLDivElement>(null)
  const timePopup = useRef<HTMLDivElement>(null)
  const focusDay = () => parts.current?.querySelector('button')?.focus()
  const timeInput = () => timeGroup.current?.querySelector('input')
  useReset(parts, () => {
    setDraft(null)
    setLeft(null)
  })

  const { portal } = useDotzy()
  const live = useLive()
  const language = useLocale(locale)
  const [halves, setHalves] = useState<boolean>()
  const clock = useMemo(() => clockOf(halves, language), [halves, language])
  const written = useMemo(() => {
    const format = (options: Intl.DateTimeFormatOptions) =>
      new Intl.DateTimeFormat(language, { ...options, calendar: 'gregory' })
    return {
      day: format({ dateStyle: 'medium' }),
      moment: format({ dateStyle: 'medium', timeStyle: 'short', hour12: halves }),
    }
  }, [halves, language])
  const lookAtClock = () => {
    const control = timeInput()
    if (control) setHalves(showsHalves(control))
  }

  const step = ownStep !== undefined && ownStep > 0 ? ownStep : undefined
  const first = firstFrom(min, step ?? 1)
  const last = lastUpTo(max, step ?? 1)
  const limits = {
    min: first && isSameDay(day, first) ? partsOf(first).time : null,
    max: last && isSameDay(day, last) ? partsOf(last).time : null,
  }
  const isOff = (date: Date) =>
    typeof disabledDates === 'function'
      ? disabledDates(date)
      : (disabledDates?.some((one) => known(one) && isSameDay(one, date)) ?? false)

  /** What is wrong, and the part to put right. */
  const problem = (whole: boolean): { part: 'day' | 'time'; message: string } | undefined => {
    if (!day && !time) return undefined
    if (!day || !time) {
      const part = day ? 'time' : 'day'
      return whole ? { part, message: missingMessage(part) } : undefined
    }
    const at = momentOf({ day, time }, min)
    if (!at) {
      const message = skippedMessage(clock.time(minutesOf(time)), written.day.format(day))
      return { part: 'time', message }
    }
    if (isOff(day)) return { part: 'day', message: dayMessage }
    if ((first && at < first) || (last && at > last)) {
      const show = (limit: Date | undefined) => limit && written.moment.format(limit)
      return {
        part: limits.min || limits.max ? 'time' : 'day',
        message: rangeMessage(show(first), show(last)),
      }
    }
    if (step && minutesOf(time) % step !== 0) return { part: 'time', message: stepMessage(step) }
    return undefined
  }

  const check = useRef(problem)
  useEffect(() => {
    check.current = problem
  })
  useEffect(() => {
    const control = input.current
    if (!control) return
    checks.set(control, () => check.current(true)?.message)
    return () => {
      checks.delete(control)
    }
  }, [input])

  const change = (next: Parts) => {
    const at = momentOf(next, min)
    // With a moment the old draft stays, in case the page does not take it.
    if (!at) setDraft(next)
    if (at?.getTime() === moment?.getTime()) return
    changed()
    setHeld(at)
    onValueChange?.(at)
  }

  const onOpenChange =
    (part: 'day' | 'time') => (next: boolean, details: Popover.Root.ChangeEventDetails) => {
      if (next) lookAtClock()
      else {
        const away = details.reason === 'outside-press' || details.reason === 'focus-out'
        setLeft((now) => (away ? 'field' : (now ?? 'list')))
      }
      setOpen((now) => (next ? part : now === part ? null : now))
    }
  const close = () => {
    setOpen(null)
    setLeft((now) => now ?? 'list')
  }

  const id = useId()
  const labelId = `${id}label`
  const dayId = `${id}day`
  const dayValueId = `${id}value`
  const openId = `${id}open`
  const clearId = `${id}clear`
  const requiredId = `${id}required`
  const messagesId = `${id}messages`
  // While a list is open, what is filled in is about to change.
  const wrong = left && !open ? problem(left === 'field')?.message : undefined
  const message = disabled ? undefined : error || wrong
  const active = focused || open !== null

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-datetime ${className}` : 'dz-field dz-datetime'}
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
        onBlur={(event) => {
          onBlur?.(event)
          const to = event.relatedTarget
          const inside = [event.currentTarget, dayPopup.current, timePopup.current]
          if (!open && !inside.some((box) => box?.contains(to))) setLeft('field')
        }}
      >
        <div ref={parts} className="dz-datetime-parts">
          <Popover.Root open={open === 'day'} onOpenChange={onOpenChange('day')}>
            <Popover.Trigger
              id={`${id}trigger`}
              disabled={disabled}
              aria-labelledby={`${dayId} ${dayValueId}`}
              // The field knows its own controls only, and this one is a popover's button.
              aria-describedby={joined(
                required && requiredId,
                (description || message) && messagesId,
              )}
              className="dz-date-trigger"
            >
              <span id={dayId} hidden>
                {dayLabel}
              </span>
              <span
                // A server may be in another time zone, where the same moment is on another day.
                key={String(live)}
                id={dayValueId}
                data-empty={day ? undefined : true}
                suppressHydrationWarning
              >
                {day ? written.day.format(day) : placeholder}
              </span>
            </Popover.Trigger>
            <Popover.Portal container={portal}>
              <Popover.Positioner
                className="dz-date-positioner"
                align="start"
                sideOffset={16}
                collisionPadding={8}
              >
                <Popover.Popup
                  ref={dayPopup}
                  className="dz-date-popup"
                  aria-labelledby={`${dayId} ${labelId}`}
                  initialFocus={() =>
                    dayPopup.current?.querySelector<HTMLElement>('.dz-date-button[tabindex="0"]') ??
                    true
                  }
                >
                  <Days
                    range={false}
                    chosen={day && [day, day]}
                    onPick={(next) => {
                      change({ day: next, time })
                      close()
                    }}
                    min={first}
                    max={last}
                    disabledDates={disabledDates}
                    locale={locale}
                    previousMonthLabel={previousMonthLabel}
                    nextMonthLabel={nextMonthLabel}
                    todayLabel={todayLabel}
                    selectedLabel={selectedLabel}
                  />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          <Popover.Root open={open === 'time'} onOpenChange={onOpenChange('time')}>
            <div ref={timeGroup} className="dz-time-group">
              {/* The browser's own time input shows 12 or 24 hours as the visitor has it. */}
              <Field.Control
                type="time"
                className="dz-field-input dz-time-input"
                aria-label={timeLabel}
                data-empty={time ? undefined : true}
                aria-required={required || undefined}
                value={time ?? ''}
                step={step ? step * 60 : undefined}
                suppressHydrationWarning
                onValueChange={(next) => change({ day, time: next || null })}
                onFocus={() => {
                  setFocused(true)
                  lookAtClock()
                }}
                onBlur={() => setFocused(false)}
                onKeyDown={(event) => {
                  // The keys that would open the browser's own list.
                  const asked =
                    event.key === ' ' ||
                    event.key === 'F4' ||
                    (event.altKey && event.key === 'ArrowDown')
                  if (!asked) return
                  event.preventDefault()
                  setOpen('time')
                }}
              />
              <Popover.Trigger
                id={openId}
                className="dz-time-open"
                aria-label={openLabel}
                disabled={disabled}
              >
                <Icon name="clock" />
              </Popover.Trigger>
            </div>
            <Popover.Portal container={portal}>
              <Popover.Positioner
                className="dz-time-positioner"
                anchor={timeGroup}
                align="end"
                sideOffset={16}
                collisionPadding={8}
              >
                <Popover.Popup
                  ref={timePopup}
                  className="dz-time-popup"
                  aria-labelledby={`${openId} ${labelId}`}
                  initialFocus={() =>
                    timePopup.current?.querySelector<HTMLElement>('input:checked') ??
                    timePopup.current?.querySelector<HTMLElement>('input:enabled') ??
                    true
                  }
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter') return
                    event.preventDefault()
                    // Arrows choose as they move. Where it opened, nothing may be chosen yet.
                    const { target } = event
                    if (target instanceof HTMLInputElement && !target.checked) target.click()
                    close()
                  }}
                >
                  <Picker
                    at={time ? minutesOf(time) : undefined}
                    onPick={(at) => change({ day, time: timeOf(at) })}
                    clock={clock}
                    hourLabel={hourLabel}
                    minuteLabel={minuteLabel}
                    min={limits.min ?? undefined}
                    max={limits.max ?? undefined}
                    step={step}
                  />
                </Popover.Popup>
              </Popover.Positioner>
            </Popover.Portal>
          </Popover.Root>
          {clearable && (day || time) && !disabled ? (
            <button
              type="button"
              className="dz-date-clear"
              aria-labelledby={`${clearId} ${labelId}`}
              onClick={() => {
                const control = timeInput()
                // An hour without its minutes is in there, and yet its value is empty.
                if (control) control.value = ''
                change(NONE)
                setLeft(null)
                focusDay()
              }}
            >
              <span id={clearId}>{clearLabel}</span>
            </button>
          ) : null}
          <HeldInput
            ref={input}
            name={name}
            form={form}
            disabled={disabled}
            required={required}
            value={text}
            onFocus={() => {
              const part = problem(true)?.part ?? (day ? 'time' : 'day')
              if (part === 'time') timeInput()?.focus()
              else focusDay()
            }}
          />
        </div>
      </div>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : active ? 'lit' : 'idle'}
        value={message && active ? 1 : undefined}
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
