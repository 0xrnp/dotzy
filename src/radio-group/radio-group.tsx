import { Field } from '@base-ui/react/field'
import { Fieldset } from '@base-ui/react/fieldset'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup as Base } from '@base-ui/react/radio-group'
import type { ComponentProps, ReactNode } from 'react'
import { Choice, Head, Messages, useHeld } from '../field/parts'
import { Dots } from '../look/dots'
import '../checkbox/checkbox.css'
import './radio-group.css'

export interface RadioOption<V extends string = string> {
  value: V
  label: ReactNode
  description?: ReactNode
  disabled?: boolean | undefined
}

export interface RadioGroupProps<V extends string = string>
  extends Omit<
    ComponentProps<typeof Base>,
    'className' | 'children' | 'render' | 'value' | 'defaultValue' | 'onValueChange'
  > {
  className?: string | undefined
  label: ReactNode
  options: readonly RadioOption<V>[]
  value?: NoInfer<V> | null | undefined
  defaultValue?: NoInfer<V> | undefined
  onValueChange?: ((value: V) => void) | undefined
  /** Options with a description are always one under another. */
  direction?: 'column' | 'row' | undefined
  description?: ReactNode
  error?: string | undefined
  requiredLabel?: ReactNode
}

export function RadioGroup<V extends string = string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  direction = 'column',
  description,
  error,
  name,
  disabled = false,
  required,
  requiredLabel,
  className,
  ...rest
}: RadioGroupProps<V>) {
  const [chosen, setChosen, ref] = useHeld<V | null>(value, defaultValue ?? null)
  const message = disabled ? undefined : error || undefined
  const rows = options.some((option) => option.description)
  return (
    <Field.Root
      ref={ref}
      className={className ? `dz-radio-group ${className}` : 'dz-radio-group'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Fieldset.Root
        className="dz-choices"
        data-direction={rows ? 'column' : direction}
        data-rows={rows || undefined}
        render={
          <Base<V | null>
            {...rest}
            value={chosen}
            required={required}
            onValueChange={(next) => {
              setChosen(next)
              if (next !== null) onValueChange?.(next)
            }}
          />
        }
      >
        <Head required={required} requiredLabel={requiredLabel}>
          <Fieldset.Legend className="dz-field-label">{label}</Fieldset.Legend>
        </Head>
        {options.map((option) => (
          <Field.Item key={option.value} className="dz-radio-item">
            <Choice
              label={option.label}
              description={option.description}
              control={(aria) => (
                <Radio.Root
                  {...aria}
                  value={option.value}
                  disabled={option.disabled ?? false}
                  className="dz-pick dz-radio"
                  data-round=""
                >
                  <Radio.Indicator keepMounted>
                    <Dots round />
                  </Radio.Indicator>
                </Radio.Root>
              )}
            />
          </Field.Item>
        ))}
      </Fieldset.Root>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
