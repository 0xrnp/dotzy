import { Field as BaseField } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import { Wire } from '../wire'
import './field.css'

export interface FieldProps
  extends Omit<
    ComponentProps<typeof BaseField.Control>,
    'className' | 'children' | 'value' | 'defaultValue' | 'onValueChange' | 'render'
  > {
  className?: string | undefined
  label: ReactNode
  description?: ReactNode
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?: ComponentProps<typeof BaseField.Control>['onValueChange']
  /** Runs when the field loses focus and, after a first error, on every change. */
  check?: ((value: string) => string | undefined) | undefined
  /** A message from elsewhere, such as a server. Wins over `check`. */
  error?: string | undefined
  multiline?: boolean | undefined
  /** Height in lines when `multiline`. */
  rows?: number | undefined
  requiredLabel?: ReactNode
}

const WIRE = { sag: 4, every: 70 } as const

export function Field({
  label,
  description,
  className,
  value,
  defaultValue,
  onValueChange,
  check,
  error,
  multiline = false,
  rows = 3,
  requiredLabel = 'required',
  name,
  disabled = false,
  required,
  onFocus,
  onBlur,
  ...rest
}: FieldProps) {
  const [typed, setTyped] = useState(defaultValue ?? '')
  const [armed, setArmed] = useState(false)
  const [focused, setFocused] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const initial = useRef(defaultValue ?? '')

  // A form reset empties the input without a change event.
  useEffect(() => {
    const form = root.current?.closest('form')
    const reset = () => {
      setTyped(initial.current)
      setArmed(false)
    }
    form?.addEventListener('reset', reset)
    return () => form?.removeEventListener('reset', reset)
  }, [])

  const message = disabled ? undefined : error || (armed ? check?.(value ?? typed) : undefined)

  return (
    <BaseField.Root
      ref={root}
      className={className ? `ww-field ${className}` : 'ww-field'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <div className="ww-field-head">
        <BaseField.Label className="ww-field-label">{label}</BaseField.Label>
        {required ? (
          <span className="ww-field-required" aria-hidden="true">
            {requiredLabel}
          </span>
        ) : null}
      </div>
      <BaseField.Control
        {...rest}
        {...(multiline ? { render: <textarea rows={rows} /> } : {})}
        {...(value === undefined ? { defaultValue } : { value })}
        required={required}
        className="ww-field-input"
        onValueChange={(next, details) => {
          onValueChange?.(next, details)
          if (!details.isCanceled) setTyped(next)
        }}
        onFocus={(event) => {
          onFocus?.(event)
          setFocused(true)
        }}
        onBlur={(event) => {
          onBlur?.(event)
          setFocused(false)
          if (check?.(event.currentTarget.value)) setArmed(true)
        }}
      />
      <Wire
        className="ww-field-wire"
        signal={message ? 'strained' : focused ? 'done' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      {/* Both messages share one cell, so the space does not change when they swap. */}
      <div className="ww-field-messages">
        {message ? (
          description ? (
            <div className="ww-field-description" data-replaced="" aria-hidden="true">
              {description}
            </div>
          ) : null
        ) : description ? (
          <BaseField.Description render={<div />} className="ww-field-description">
            {description}
          </BaseField.Description>
        ) : null}
        <div className="ww-field-live" aria-live="polite">
          {message ? (
            <BaseField.Error match className="ww-field-error">
              {message}
            </BaseField.Error>
          ) : null}
        </div>
      </div>
    </BaseField.Root>
  )
}
