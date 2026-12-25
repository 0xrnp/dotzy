import { Field } from '@base-ui/react/field'
import { Popover } from '@base-ui/react/popover'
import { type ComponentProps, type ReactNode, useId, useMemo, useRef, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import { clockOf, showsHalves } from './clock'
import { Picker } from './picker'
import { inRange, minutesOf, onStep, timeOf } from './times'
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
  /** "HH:MM". */
  max?: string | undefined
  /** In minutes, counted from `min`. */
  step?: number | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
  /** Said when the time is outside `min` and `max`. It gets them in the visitor's form. */
  rangeMessage?: ((min: string | undefined, max: string | undefined) => string) | undefined
  stepMessage?: ((step: number) => string) | undefined
  /** Names the button beside the time, and what it opens. */
  openLabel?: string | undefined
  hourLabel?: string | undefined
  minuteLabel?: string | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const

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
  openLabel = 'Choose a time',
  hourLabel = 'Hour',
  minuteLabel = 'Minute',
  name,
  disabled = false,
  readOnly = false,
  required,
  onFocus,
  onBlur,
  onKeyDown,
  ...rest
}: TimeFieldProps) {
  const [time, setTime, ref] = useHeld<string | null>(value, defaultValue ?? null)
  const [focused, setFocused] = useState(false)
  // As in `Field`, nothing is said about a time until the field has been left once.
  const [left, setLeft] = useState(false)
  const [open, setOpen] = useState(false)
  const { portal } = useDotwork()
  const group = useRef<HTMLDivElement>(null)
  const [halves, setHalves] = useState<boolean>()
  const locale = useLocale()
  const clock = useMemo(() => clockOf(halves, locale), [halves, locale])
  const show = (limit: string) => clock.time(minutesOf(limit))
  const lookAtClock = () => {
    const input = group.current?.querySelector('input')
    if (input) setHalves(showsHalves(input))
  }
  const popup = useRef<HTMLDivElement>(null)
  const labelId = useId()
  const openId = useId()

  const check = () => {
    if (!time) return undefined
    const at = minutesOf(time)
    if (!inRange(at, { min, max })) return rangeMessage(min && show(min), max && show(max))
    return step && !onStep(at, { min, step }) ? stepMessage(step) : undefined
  }
  const change = (next: string | null) => {
    setTime(next)
    onValueChange?.(next)
  }
  /** As if it was typed, so that a form and what listens to it hear about it too. */
  const type = (next: string) => {
    const input = group.current?.querySelector('input')
    if (!input) return
    // Past React, which would otherwise take the event for one it caused.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, next)
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
  const message = disabled ? undefined : error || (left ? check() : undefined)

  return (
    <Field.Root
      ref={ref}
      className={className ? `dw-field dw-time ${className}` : 'dw-field dw-time'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label id={labelId} className="dw-field-label">
          {label}
        </Field.Label>
      </Head>
      <Popover.Root
        open={open}
        onOpenChange={(next) => {
          if (next) lookAtClock()
          else setLeft(true)
          setOpen(next)
        }}
      >
        <div ref={group} className="dw-time-group">
          {/* The browser's own time input shows 12 or 24 hours as the visitor has it. */}
          <Field.Control
            {...rest}
            type="time"
            className="dw-field-input dw-time-input"
            value={time ?? ''}
            min={min}
            max={max}
            step={step ? step * 60 : undefined}
            required={required}
            readOnly={readOnly}
            onValueChange={(next) => change(next || null)}
            onFocus={(event) => {
              onFocus?.(event)
              setFocused(true)
              lookAtClock()
            }}
            onBlur={(event) => {
              setFocused(false)
              // Into its own list is not away from the field.
              if (popup.current?.contains(event.relatedTarget)) return
              onBlur?.(event)
              setLeft(true)
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event)
              // The keys that would open the browser's own list.
              const asked = event.key === ' ' || event.key === 'F4'
              if (event.defaultPrevented || !(asked || (event.altKey && event.key === 'ArrowDown')))
                return
              event.preventDefault()
              if (!readOnly) setOpen(true)
            }}
          />
          <Popover.Trigger
            id={openId}
            className="dw-time-open"
            aria-label={openLabel}
            aria-labelledby={`${openId} ${labelId}`}
            disabled={disabled || readOnly}
          >
            <Icon name="clock" />
          </Popover.Trigger>
        </div>
        <Popover.Portal container={portal}>
          {/* Offset past the wire, which stays lit while this is open. */}
          <Popover.Positioner
            className="dw-time-positioner"
            anchor={group}
            align="end"
            sideOffset={16}
            collisionPadding={8}
          >
            <Popover.Popup
              ref={popup}
              className="dw-time-popup"
              aria-labelledby={`${openId} ${labelId}`}
              initialFocus={() =>
                popup.current?.querySelector<HTMLElement>('input:checked') ??
                popup.current?.querySelector<HTMLElement>('input:enabled') ??
                true
              }
              onKeyDown={(event) => {
                if (event.key !== 'Enter') return
                event.preventDefault()
                // Arrows choose as they move. Where it opened, nothing may be chosen yet.
                const { target } = event
                if (target instanceof HTMLInputElement && !target.checked) target.click()
                setOpen(false)
                setLeft(true)
              }}
            >
              <Picker
                at={time ? minutesOf(time) : undefined}
                onPick={(at) => type(timeOf(at))}
                clock={clock}
                hourLabel={hourLabel}
                minuteLabel={minuteLabel}
                min={min}
                max={max}
                step={step}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
      <Wire
        className="dw-field-wire"
        signal={message ? 'strained' : focused || open ? 'lit' : 'idle'}
        value={message && (focused || open) ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
