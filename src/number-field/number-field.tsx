import { Field } from '@base-ui/react/field'
import { NumberField as Base } from '@base-ui/react/number-field'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import './number-field.css'

export interface NumberFieldProps
  extends Omit<ComponentProps<typeof Base.Root>, 'className' | 'children' | 'render' | 'locale'> {
  className?: string | undefined
  label: ReactNode
  description?: ReactNode
  error?: string | undefined
  placeholder?: string | undefined
  requiredLabel?: ReactNode
  decrementLabel?: string | undefined
  incrementLabel?: string | undefined
  /** How the number is written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
}

const WIRE = { sag: 4, every: 70, still: true } as const

export function NumberField({
  label,
  description,
  error,
  className,
  placeholder,
  requiredLabel,
  decrementLabel = 'Decrease',
  incrementLabel = 'Increase',
  locale,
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
      className={className ? `dz-field dz-number ${className}` : 'dz-field dz-number'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <Field.Label className="dz-field-label">{label}</Field.Label>
      </Head>
      <Base.Root
        {...rest}
        locale={useLocale(locale)}
        value={held}
        required={required}
        onValueChange={(next, details) => {
          onValueChange?.(next, details)
          if (!details.isCanceled) setHeld(next)
        }}
      >
        <Base.Group className="dz-number-group">
          <Base.Decrement className="dz-number-step" aria-label={decrementLabel}>
            <Icon name="minus" />
          </Base.Decrement>
          <Base.Input
            className="dz-field-input dz-number-input"
            placeholder={placeholder}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
          />
          <Base.Increment className="dz-number-step" aria-label={incrementLabel}>
            <Icon name="plus" />
          </Base.Increment>
        </Base.Group>
      </Base.Root>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : focused ? 'lit' : 'idle'}
        value={message && focused ? 1 : undefined}
        options={WIRE}
      />
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
