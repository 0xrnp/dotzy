import { Field } from '@base-ui/react/field'
import {
  type ComponentPropsWithRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Wire } from '../wire'
import { type DayLimits, type DayMark, Days, type DayWords, distinct, MarkDot } from './days'
import { type DayRange, dayOf, isoOf, rangeOf, useRangePick } from './range'
import './calendar.css'

interface CommonProps
  extends Omit<
      ComponentPropsWithRef<'fieldset'>,
      'children' | 'className' | 'defaultValue' | 'onSelect' | 'role'
    >,
    DayLimits,
    DayWords {
  className?: string | undefined
  label: ReactNode
  /** What is on which day: a dot under the day, a word below the month, and read out. */
  marks?: readonly DayMark[] | undefined
  /** How many months beside each other, when there is room. */
  months?: number | undefined
  /** The month to open with. That of the value if left out, or else this month. */
  defaultMonth?: Date | undefined
  /** Called with the first day of the month that is turned to, for example to fetch its marks. */
  onMonthChange?: ((month: Date) => void) | undefined
  /** How days and months are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  /** Without it, pressing the chosen day once more takes it back. */
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** A form gets YYYY-MM-DD under this name. For a range it gets two, the first day first. */
  name?: string | undefined
  /** Said between the two presses that choose a range. */
  pickLastText?: string | undefined
}

interface OneProps extends CommonProps {
  /** Two presses choose a first and a last day. */
  range?: false | undefined
  /** A calendar day in local time. The time of day is ignored. */
  value?: Date | null | undefined
  defaultValue?: Date | null | undefined
  onValueChange?: ((value: Date | null) => void) | undefined
}

interface RangeProps extends CommonProps {
  range: true
  value?: DayRange | null | undefined
  defaultValue?: DayRange | null | undefined
  /** Called when both days are chosen. */
  onValueChange?: ((value: DayRange) => void) | undefined
}

export type CalendarProps = OneProps | RangeProps

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 7, still: true } as const
const MONTH = 7 * 40
const GAP = 28

/** How many months fit beside each other, up to `most`. */
function useRoomFor(most: number) {
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(most)
  useEffect(() => {
    const element = box.current
    if (!element) return
    const measure = () => {
      const width = element.clientWidth
      if (width > 0) setRoom(Math.max(1, Math.floor((width + GAP) / (MONTH + GAP))))
    }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    measure()
    return () => observer.disconnect()
  }, [])
  return [box, Math.max(1, Math.min(room, most))] as const
}

/** One day, in the form of a range. */
const oneDay = (date: Date): DayRange | null => {
  const day = dayOf(date)
  return day && [day, day]
}

export function Calendar(props: CalendarProps) {
  const {
    label,
    className,
    range = false,
    value: _value,
    defaultValue: _defaultValue,
    onValueChange: _onValueChange,
    min,
    max,
    disabledDates,
    marks = [],
    months: most = 1,
    defaultMonth,
    onMonthChange,
    locale,
    description,
    error,
    disabled = false,
    required = false,
    requiredLabel,
    name,
    form,
    previousMonthLabel,
    nextMonthLabel,
    todayLabel,
    selectedLabel,
    firstLabel,
    lastLabel,
    pickLastText = 'Now choose the last day.',
    onFocus,
    onBlur,
    onKeyDown,
    'aria-describedby': describedBy,
    ...rest
  } = props
  const [chosen, setChosen, ref] = useHeld<DayRange | null>(
    props.range ? props.value && rangeOf(props.value) : props.value && oneDay(props.value),
    (props.range
      ? props.defaultValue && rangeOf(props.defaultValue)
      : props.defaultValue && oneDay(props.defaultValue)) ?? null,
  )
  const from = isoOf(chosen?.[0])
  const to = isoOf(chosen?.[1])
  // The last input that holds a part of the value tells of any change to the whole.
  const { input, changed } = useTell(range ? `${from} ${to}` : from)
  const change = (next: DayRange | null) => {
    changed()
    setChosen(next)
    if (!props.range) props.onValueChange?.(next?.[0] ?? null)
    else if (next) props.onValueChange?.(next)
  }
  const { pending, shown, pointed, pick, point, cancel } = useRangePick(
    chosen,
    change,
    disabledDates,
  )
  const pickOne = (day: Date) => {
    const again = isoOf(day) === from
    if (!(again && required)) change(again ? null : [day, day])
  }

  const [box, months] = useRoomFor(most)
  const [focused, setFocused] = useState(false)
  const id = useId()
  const message = disabled ? undefined : error || undefined
  const focusDay = () =>
    input.current
      ?.closest('fieldset')
      ?.querySelector<HTMLElement>('.dz-date-button[tabindex="0"]')
      ?.focus()
  const held = { name, form, disabled, required, onFocus: focusDay }

  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-field dz-calendar ${className}` : 'dz-field dz-calendar'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      {/* As wide as there is room. What follows is as wide as its months. */}
      <div ref={box} className="dz-calendar-room" />
      <div className="dz-calendar-body">
        <Head required={required} requiredLabel={requiredLabel}>
          <div id={`${id}label`} className="dz-field-label">
            {label}
          </div>
        </Head>
        <fieldset
          className="dz-calendar-box"
          aria-labelledby={`${id}label`}
          {...rest}
          aria-describedby={joined(
            required && `${id}required`,
            describedBy,
            (description || message) && `${id}messages`,
          )}
          aria-disabled={disabled || undefined}
          onFocus={(event) => {
            onFocus?.(event)
            setFocused(true)
          }}
          onBlur={(event) => {
            onBlur?.(event)
            setFocused(false)
            // Gone on to something else, so the range stays as it was.
            const next = event.relatedTarget
            if (next && !event.currentTarget.contains(next)) cancel()
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event)
            if (event.key !== 'Escape' || !pending || event.defaultPrevented) return
            event.preventDefault()
            // Only this is given up, and not the dialog around it.
            event.stopPropagation()
            cancel()
          }}
        >
          <Days
            range={range}
            chosen={range ? shown : chosen}
            pending={pending}
            pointed={pointed}
            onPick={range ? pick : pickOne}
            onPoint={point}
            months={months}
            defaultMonth={defaultMonth}
            onMonthChange={onMonthChange}
            marks={marks}
            min={min}
            max={max}
            disabledDates={disabledDates}
            disabled={disabled}
            locale={locale}
            previousMonthLabel={previousMonthLabel}
            nextMonthLabel={nextMonthLabel}
            todayLabel={todayLabel}
            selectedLabel={selectedLabel}
            firstLabel={firstLabel}
            lastLabel={lastLabel}
          />
          {marks.length > 0 ? (
            <ul className="dz-calendar-marks" aria-hidden="true">
              {distinct(marks).map(({ label: text, color }) => (
                <li key={`${text} ${color}`}>
                  <MarkDot color={color} />
                  {text}
                </li>
              ))}
            </ul>
          ) : null}
          {required ? (
            <span id={`${id}required`} hidden>
              {requiredLabel ?? 'required'}
            </span>
          ) : null}
          <span role="status" className="dz-hidden">
            {pending ? pickLastText : null}
          </span>
          {range ? <HeldInput {...held} value={from} /> : null}
          <HeldInput {...held} ref={input} value={to} />
        </fieldset>
        <Wire
          className="dz-calendar-wire"
          signal={message ? 'strained' : focused ? 'lit' : 'idle'}
          value={message && focused ? 1 : undefined}
          options={WIRE}
        />
      </div>
      <div id={`${id}messages`}>
        <Messages description={description} message={message} />
      </div>
    </Field.Root>
  )
}
