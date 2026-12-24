import { Field } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Wire } from '../wire'
import './time-field.css'

export interface TimeFieldProps
  extends Omit<
    ComponentProps<typeof Field.Control>,
    | 'className'
    | 'children'
    | 'render'
    | 'type'
    | 'value'
    | 'defaultValue'
    | 'onValueChange'
    | 'min'
    | 'max'
    | 'step'
  > {
  className?: string | undefined
  label: ReactNode
  /** "HH:MM" in 24 hours. `null` while nothing whole is typed. */
  value?: string | null | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string | null) => void) | undefined
  /** "HH:MM". A `min` later than `max` is a range over midnight. */
  min?: string | undefined
  max?: string | undefined
  /** In minutes, counted from `min`. */
  step?: number | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** Said when the time is outside `min` and `max`. It gets them in the visitor's form. */
  rangeMessage?: ((min: string | undefined, max: string | undefined) => string) | undefined
  stepMessage?: ((step: number) => string) | undefined
}

const WIRE = { sag: 4, every: 70 } as const

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5))

/** The visitor's own 12 or 24 hour form. */
const show = (time: string) =>
  new Intl.DateTimeFormat(undefined, {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  }).format(minutes(time) * 60_000)

function words(min: string | undefined, max: string | undefined) {
  if (min && max) return `Choose a time from ${min} to ${max}.`
  return min ? `Choose ${min} or later.` : `Choose ${max} or earlier.`
}

export function TimeField({
  label,
  description,
  error,
  className,
  value,
  defaultValue,
  onValueChange,
  min,
  max,
  step,
  requiredLabel,
  rangeMessage = words,
  stepMessage = (size) => `Use steps of ${size} minutes.`,
  name,
  disabled = false,
  required,
  onFocus,
  onBlur,
  ...rest
}: TimeFieldProps) {
  const [time, setTime, ref] = useHeld<string | null>(value, defaultValue ?? null)
  const [focused, setFocused] = useState(false)
  // As in `Field`, nothing is said about a time until the field has been left once.
  const [left, setLeft] = useState(false)

  const check = () => {
    if (!time) return undefined
    const at = minutes(time)
    const early = min !== undefined && at < minutes(min)
    const late = max !== undefined && at > minutes(max)
    const overnight = min !== undefined && max !== undefined && minutes(min) > minutes(max)
    if (overnight ? early && late : early || late) {
      return rangeMessage(min && show(min), max && show(max))
    }
    if (step && (at - minutes(min ?? '00:00')) % step !== 0) return stepMessage(step)
    return undefined
  }
  const message = disabled ? undefined : error || (left ? check() : undefined)

  return (
    <Field.Root
      ref={ref}
      className={className ? `ww-field ww-time ${className}` : 'ww-field ww-time'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="ww-field-label">{label}</Field.Label>
      </Head>
      {/* The browser's own time input shows 12 or 24 hours as the visitor has it. */}
      <Field.Control
        {...rest}
        type="time"
        className="ww-field-input ww-time-input"
        {...(value === undefined ? { defaultValue } : { value: value ?? '' })}
        min={min}
        max={max}
        step={step ? step * 60 : undefined}
        required={required}
        onValueChange={(next) => {
          setTime(next || null)
          onValueChange?.(next || null)
        }}
        onFocus={(event) => {
          onFocus?.(event)
          setFocused(true)
        }}
        onBlur={(event) => {
          onBlur?.(event)
          setFocused(false)
          setLeft(true)
        }}
      />
      <Wire
        className="ww-field-wire"
        signal={message ? 'strained' : focused ? 'done' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
