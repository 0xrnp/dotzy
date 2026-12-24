import { Select as Base } from '@base-ui/react/select'
import type { ComponentProps, ReactNode } from 'react'
import { useLook } from '../look/provider'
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
  disabled?: boolean | undefined
  /** Submits the chosen value with a form. */
  name?: string | undefined
  emptyText?: ReactNode
  className?: string | undefined
}

export function Select<V extends string = string>({
  label,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = 'Choose one',
  disabled = false,
  name,
  emptyText = 'No options',
  className,
  ...rest
}: SelectProps<V>) {
  const { portal } = useLook()

  return (
    <div className={className ? `ww-select ${className}` : 'ww-select'}>
      <Base.Root<V>
        items={options}
        value={value}
        defaultValue={defaultValue}
        onValueChange={(next) => {
          if (next !== null) onValueChange?.(next)
        }}
        disabled={disabled}
        name={name}
      >
        <Base.Label className="ww-select-label">{label}</Base.Label>
        <Base.Trigger {...rest} className="ww-box ww-select-trigger">
          <Base.Value className="ww-select-value" placeholder={placeholder} />
          <Base.Icon className="ww-select-icon" aria-hidden="true">
            ▾
          </Base.Icon>
        </Base.Trigger>
        <Base.Portal container={portal}>
          <Base.Positioner
            className="ww-select-positioner"
            alignItemWithTrigger={false}
            sideOffset={6}
            collisionPadding={8}
          >
            <Base.Popup className="ww-select-popup">
              {options.length === 0 ? <div className="ww-select-empty">{emptyText}</div> : null}
              <Base.List className="ww-select-list">
                {options.map((option) => (
                  <Base.Item
                    key={option.value}
                    value={option.value}
                    label={option.label}
                    disabled={option.disabled ?? false}
                    className="ww-select-item"
                  >
                    <Base.ItemText>{option.label}</Base.ItemText>
                    <Base.ItemIndicator className="ww-select-mark">✓</Base.ItemIndicator>
                  </Base.Item>
                ))}
              </Base.List>
            </Base.Popup>
          </Base.Positioner>
        </Base.Portal>
      </Base.Root>
    </div>
  )
}
