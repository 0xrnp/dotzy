import { Field as BaseField } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import { Wire } from '../wire'
import { checks } from './checks'
import { Head, Messages } from './parts'
import { useReset } from './use-reset'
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
  /**
   * Runs when the field loses focus and, after a first error, on every change. A `Form` runs it for
   * a field that nobody has touched as well.
   */
  check?: ((value: string) => string | undefined) | undefined
  /** A message from elsewhere, such as a server. Wins over `check`. */
  error?: string | undefined
  /** A box for longer text. */
  multiline?: boolean | undefined
  /** Height in lines when `multiline`. */
  rows?: number | undefined
  requiredLabel?: ReactNode
}

const WIRE = { sag: 4, every: 70, still: true } as const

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
  requiredLabel,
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
  useReset(root, () => {
    setTyped(initial.current)
    setArmed(false)
  })

  useEffect(() => {
    const control = root.current?.querySelector('.dz-field-input')
    if (!control || !check) return
    checks.set(control, check)
    return () => {
      checks.delete(control)
    }
  }, [check])

  const message = disabled ? undefined : error || (armed ? check?.(value ?? typed) : undefined)

  return (
    <BaseField.Root
      ref={root}
      className={className ? `dz-field ${className}` : 'dz-field'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <BaseField.Label className="dz-field-label">{label}</BaseField.Label>
      </Head>
      <BaseField.Control
        {...rest}
        {...(multiline ? { render: <textarea rows={rows} /> } : {})}
        {...(value === undefined ? { defaultValue } : { value })}
        required={required}
        className="dz-field-input"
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
        className="dz-field-wire"
        signal={message ? 'strained' : focused ? 'lit' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
    </BaseField.Root>
  )
}
