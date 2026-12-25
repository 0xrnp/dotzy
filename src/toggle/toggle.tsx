import { Field } from '@base-ui/react/field'
import { Fieldset } from '@base-ui/react/fieldset'
import { Radio } from '@base-ui/react/radio'
import { RadioGroup } from '@base-ui/react/radio-group'
import { Toggle as Base } from '@base-ui/react/toggle'
import type { ComponentProps, ReactNode } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Wire } from '../wire'
import './toggle.css'

export interface ToggleProps
  extends Omit<ComponentProps<typeof Base>, 'className' | 'render' | 'value'> {
  className?: string | undefined
  /** Submitted with a form while pressed, when there is a `name`. */
  value?: string | undefined
  /** Its name in a form. */
  name?: string | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 3, gap: 6, every: 50 } as const

export function Toggle({
  children,
  className,
  pressed,
  defaultPressed = false,
  onPressedChange,
  disabled = false,
  name,
  value = 'on',
  ...rest
}: ToggleProps) {
  const [on, setOn, ref] = useHeld(pressed, defaultPressed)
  return (
    <>
      <Base
        {...rest}
        ref={ref}
        className={className ? `dw-toggle ${className}` : 'dw-toggle'}
        pressed={on}
        disabled={disabled}
        onPressedChange={(next, details) => {
          onPressedChange?.(next, details)
          if (!details.isCanceled) setOn(next)
        }}
      >
        {children}
        <Wire className="dw-toggle-wire" value={on ? 1 : 0} options={WIRE} />
      </Base>
      {name && on && !disabled ? <input type="hidden" name={name} value={value} /> : null}
    </>
  )
}

export interface SegmentedOption<V extends string = string> {
  value: V
  label: ReactNode
  disabled?: boolean | undefined
}

export interface SegmentedControlProps<V extends string = string>
  extends Omit<
    ComponentProps<typeof RadioGroup>,
    'className' | 'children' | 'render' | 'value' | 'defaultValue' | 'onValueChange'
  > {
  className?: string | undefined
  label: ReactNode
  options: readonly SegmentedOption<V>[]
  value?: NoInfer<V> | undefined
  /** The first option that can be chosen, when left out. */
  defaultValue?: NoInfer<V> | undefined
  onValueChange?: ((value: V) => void) | undefined
  description?: ReactNode
  error?: string | undefined
}

export function SegmentedControl<V extends string = string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  description,
  error,
  name,
  disabled = false,
  className,
  ...rest
}: SegmentedControlProps<V>) {
  const fallback = defaultValue ?? options.find((option) => !option.disabled)?.value ?? null
  const [chosen, setChosen, ref] = useHeld<V | null>(value, fallback)
  const message = disabled ? undefined : error || undefined
  const index = options.findIndex((option) => option.value === chosen)
  const share = 100 / Math.max(1, options.length)
  return (
    <Field.Root
      ref={ref}
      className={className ? `dw-segmented ${className}` : 'dw-segmented'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Fieldset.Root
        className="dw-segmented-group"
        render={
          <RadioGroup<V | null>
            {...rest}
            value={chosen}
            onValueChange={(next) => {
              setChosen(next)
              if (next !== null) onValueChange?.(next)
            }}
          />
        }
      >
        <Head>
          <Fieldset.Legend className="dw-field-label">{label}</Fieldset.Legend>
        </Head>
        <div
          className="dw-segmented-track"
          style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
        >
          {options.map((option) => (
            <Field.Item key={option.value} className="dw-segmented-item">
              <Radio.Root
                value={option.value}
                disabled={option.disabled ?? false}
                className="dw-segmented-option"
                aria-labelledby={undefined}
                nativeButton
                render={<button type="button" />}
              >
                {option.label}
              </Radio.Root>
            </Field.Item>
          ))}
          {index < 0 ? null : (
            <span
              className="dw-segmented-indicator"
              style={{ width: `${share}%`, insetInlineStart: `${index * share}%` }}
            >
              <Wire signal="lit" options={WIRE} />
            </span>
          )}
        </div>
      </Fieldset.Root>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
