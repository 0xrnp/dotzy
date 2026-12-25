import { Field } from '@base-ui/react/field'
import { Select as Base } from '@base-ui/react/select'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { Head, Messages, useHeld } from '../field/parts'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import './select.css'

export interface SelectOption<V extends string = string> {
  value: V
  label: string
  disabled?: boolean | undefined
}

export interface SelectProps<V extends string = string>
  extends Omit<
    ComponentProps<typeof Base.Trigger>,
    'className' | 'children' | 'value' | 'defaultValue' | 'name' | 'disabled'
  > {
  label: ReactNode
  options: readonly SelectOption<V>[]
  /** `null` is a controlled select with nothing chosen. */
  value?: NoInfer<V> | null | undefined
  defaultValue?: NoInfer<V> | undefined
  onValueChange?: ((value: V) => void) | undefined
  placeholder?: ReactNode
  description?: ReactNode
  error?: string | undefined
  disabled?: boolean | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits the chosen value with a form. */
  name?: string | undefined
  emptyText?: ReactNode
  className?: string | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 6, every: 60, still: true } as const

export function Select<V extends string = string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Choose one',
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  emptyText = 'No options',
  className,
  ...rest
}: SelectProps<V>) {
  const { portal } = useDotwork()
  const message = disabled ? undefined : error || undefined
  const [open, setOpen] = useState(false)
  const [chosen, setChosen, ref] = useHeld<V | null>(value, defaultValue ?? null)

  return (
    <Field.Root
      ref={ref}
      className={className ? `dw-select ${className}` : 'dw-select'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Base.Root<V>
        items={options}
        value={chosen}
        onValueChange={(next) => {
          if (next === null) return
          setChosen(next)
          onValueChange?.(next)
        }}
        onOpenChange={setOpen}
        disabled={disabled}
        required={required}
        name={name}
      >
        <Head required={required} requiredLabel={requiredLabel}>
          <Base.Label className="dw-field-label">{label}</Base.Label>
        </Head>
        <Base.Trigger {...rest} className="dw-select-trigger">
          <Base.Value className="dw-select-value" placeholder={placeholder} />
          <Base.Icon className="dw-select-icon" aria-hidden="true">
            <Icon name="down" />
          </Base.Icon>
          <Wire
            className="dw-select-wire"
            signal={message ? 'strained' : open ? 'lit' : 'idle'}
            value={message && open ? 1 : undefined}
            options={WIRE}
          />
        </Base.Trigger>
        <Base.Portal container={portal}>
          <Base.Positioner
            className="dw-select-positioner"
            alignItemWithTrigger={false}
            sideOffset={6}
            collisionPadding={8}
          >
            <Base.Popup className="dw-select-popup">
              {options.length === 0 ? <div className="dw-select-empty">{emptyText}</div> : null}
              <Base.List className="dw-select-list">
                {options.map((option) => (
                  <Base.Item
                    key={option.value}
                    value={option.value}
                    label={option.label}
                    disabled={option.disabled ?? false}
                    className="dw-select-item"
                  >
                    <Base.ItemText>{option.label}</Base.ItemText>
                    <Base.ItemIndicator className="dw-select-mark">
                      <Icon name="check" />
                    </Base.ItemIndicator>
                  </Base.Item>
                ))}
              </Base.List>
            </Base.Popup>
          </Base.Positioner>
        </Base.Portal>
      </Base.Root>
      <Messages description={description} message={message} />
    </Field.Root>
  )
}
