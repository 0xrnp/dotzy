import { Field as BaseField } from '@base-ui/react/field'
import { type ComponentProps, type ReactNode, useEffect, useRef, useState } from 'react'
import { Head, Messages } from './parts'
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
  onBlur,
  ...rest
}: FieldProps) {
  const [typed, setTyped] = useState(defaultValue ?? '')
  const [armed, setArmed] = useState(false)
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
      <Head required={required} requiredLabel={requiredLabel}>
        <BaseField.Label className="ww-field-label">{label}</BaseField.Label>
      </Head>
      <div className="ww-box">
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
          onBlur={(event) => {
            onBlur?.(event)
            if (check?.(event.currentTarget.value)) setArmed(true)
          }}
        />
      </div>
      <Messages description={description} message={message} />
    </BaseField.Root>
  )
}
