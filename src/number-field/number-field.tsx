import { Field } from '@base-ui/react/field'
import { NumberField as Base } from '@base-ui/react/number-field'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import './number-field.css'

export interface NumberFieldProps
  extends Omit<ComponentProps<typeof Base.Root>, 'className' | 'children' | 'render'> {
  className?: string | undefined
  label: ReactNode
  description?: ReactNode
  error?: string | undefined
  placeholder?: string | undefined
  requiredLabel?: ReactNode
  decrementLabel?: string | undefined
  incrementLabel?: string | undefined
}

const WIRE = { sag: 4, every: 70 } as const

export function NumberField({
  label,
  description,
  error,
  className,
  placeholder,
  requiredLabel,
  decrementLabel = 'Decrease',
  incrementLabel = 'Increase',
  value,
  defaultValue,
  onValueChange,
  name,
  disabled = false,
  required,
  ...rest
}: NumberFieldProps) {
  const [held, setHeld, ref] = useHeld<number | null>(value, defaultValue ?? null)
  const [focused, setFocused] = useState(false)
  const message = disabled ? undefined : error || undefined
  return (
    <Field.Root
      ref={ref}
      className={className ? `ww-field ww-number ${className}` : 'ww-field ww-number'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="ww-field-label">{label}</Field.Label>
      </Head>
      <Base.Root
        {...rest}
        value={held}
        required={required}
        onValueChange={(next, details) => {
          onValueChange?.(next, details)
          if (!details.isCanceled) setHeld(next)
        }}
      >
        <Base.Group className="ww-number-group">
          <Base.Decrement className="ww-number-step" aria-label={decrementLabel}>
            <Icon name="minus" />
          </Base.Decrement>
          <Base.Input
            className="ww-field-input ww-number-input"
            placeholder={placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          <Base.Increment className="ww-number-step" aria-label={incrementLabel}>
            <Icon name="plus" />
          </Base.Increment>
        </Base.Group>
      </Base.Root>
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
