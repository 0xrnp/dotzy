import { Checkbox as Base } from '@base-ui/react/checkbox'
import { CheckboxGroup as BaseGroup } from '@base-ui/react/checkbox-group'
import { Field } from '@base-ui/react/field'
import { Fieldset } from '@base-ui/react/fieldset'
import type { ComponentProps, ReactNode } from 'react'
import { Choice, type ChoiceAria, Head, Messages, useHeld } from '../field/parts'
import { Dots } from '../look/dots'
import './checkbox.css'

type BoxProps = ComponentProps<typeof Base.Root>

function Box({ className, ...rest }: Omit<BoxProps, 'className'> & { className?: string }) {
  return (
    <Base.Root {...rest} className={`ww-pick ww-checkbox-box ${className ?? ''}`}>
      <Base.Indicator keepMounted>
        <Dots />
      </Base.Indicator>
    </Base.Root>
  )
}

export interface CheckboxProps extends Omit<BoxProps, 'className' | 'children' | 'render'> {
  className?: string | undefined
  /** The label. Pressing it ticks the box. */
  children?: ReactNode
  description?: ReactNode
  error?: string | undefined
}

export function Checkbox({
  children,
  className,
  description,
  error,
  checked,
  defaultChecked = false,
  onCheckedChange,
  disabled = false,
  name,
  ...rest
}: CheckboxProps) {
  const [on, setOn, ref] = useHeld(checked, defaultChecked)
  const message = disabled ? undefined : error || undefined
  return (
    <Field.Root
      ref={ref}
      className={className ? `ww-checkbox ${className}` : 'ww-checkbox'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Choice
        label={children}
        control={({ 'aria-labelledby': labelledBy }: ChoiceAria) => (
          <Box
            aria-labelledby={labelledBy}
            {...rest}
            checked={on}
            onCheckedChange={(next, details) => {
              onCheckedChange?.(next, details)
              if (!details.isCanceled) setOn(next)
            }}
          />
        )}
      />
      <Messages description={description} message={message} />
    </Field.Root>
  )
}

export interface CheckboxOption {
  value: string
  label: ReactNode
  description?: ReactNode
  disabled?: boolean | undefined
}

export interface CheckboxGroupProps
  extends Omit<
    ComponentProps<typeof BaseGroup>,
    'className' | 'children' | 'render' | 'value' | 'defaultValue' | 'onValueChange' | 'allValues'
  > {
  className?: string | undefined
  label: ReactNode
  options: readonly CheckboxOption[]
  value?: readonly string[] | undefined
  defaultValue?: readonly string[] | undefined
  onValueChange?: ComponentProps<typeof BaseGroup>['onValueChange']
  /** Adds a parent box that ticks or clears every option. */
  selectAll?: boolean | undefined
  selectAllLabel?: ReactNode
  description?: ReactNode
  error?: string | undefined
  /** Submits one entry for each ticked option. */
  name?: string | undefined
}

const nothing: readonly string[] = []

export function CheckboxGroup({
  label,
  options,
  value,
  defaultValue = nothing,
  onValueChange,
  selectAll = false,
  selectAllLabel = 'Select all',
  description,
  error,
  name,
  disabled = false,
  className,
  ...rest
}: CheckboxGroupProps) {
  const [ticked, setTicked, ref] = useHeld(value, defaultValue)
  const message = disabled ? undefined : error || undefined
  return (
    <Field.Root
      ref={ref}
      className={className ? `ww-checkbox-group ${className}` : 'ww-checkbox-group'}
      name={name}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Fieldset.Root
        className="ww-choices"
        render={
          <BaseGroup
            {...rest}
            value={[...ticked]}
            allValues={options.map((option) => option.value)}
            onValueChange={(next, details) => {
              onValueChange?.(next, details)
              if (!details.isCanceled) setTicked(next)
            }}
          />
        }
      >
        <Head>
          <Fieldset.Legend className="ww-field-label">{label}</Fieldset.Legend>
        </Head>
        {selectAll && options.length > 0 ? (
          <Field.Item className="ww-checkbox-all">
            <Choice label={selectAllLabel} control={(aria) => <Box {...aria} parent />} />
          </Field.Item>
        ) : null}
        {options.map((option) => (
          <Field.Item key={option.value}>
            <Choice
              label={option.label}
              description={option.description}
              control={(aria) => (
                <Box {...aria} value={option.value} disabled={option.disabled ?? false} />
              )}
            />
          </Field.Item>
        ))}
      </Fieldset.Root>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
