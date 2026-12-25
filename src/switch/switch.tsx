import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { type ComponentProps, type ReactNode, useId } from 'react'
import { useHeld } from '../field/parts'
import { Wire } from '../wire'
import './switch.css'

export interface SwitchProps
  extends Omit<ComponentProps<typeof BaseSwitch.Root>, 'className' | 'children' | 'render'> {
  className?: string | undefined
  /** The label. Pressing it toggles the switch. */
  children?: ReactNode
}

// Turning a switch off is a choice, so it breaks without sparks.
const WIRE = { sparks: 0, sag: 7, gap: 8, every: 36 } as const

export function Switch({
  children,
  className,
  id,
  checked,
  defaultChecked = false,
  onCheckedChange,
  ...rest
}: SwitchProps) {
  const [on, setOn, ref] = useHeld(checked, defaultChecked)
  const ownId = useId()
  const inputId = id ?? ownId
  return (
    <div ref={ref} className={className ? `dw-switch ${className}` : 'dw-switch'}>
      <BaseSwitch.Root
        {...rest}
        checked={on}
        onCheckedChange={(next, details) => {
          onCheckedChange?.(next, details)
          if (!details.isCanceled) setOn(next)
        }}
        id={inputId}
        className="dw-switch-control"
        nativeButton
        render={(props, { checked }) => (
          <button {...props} type="button">
            <Wire
              className="dw-switch-wire"
              signal={checked ? 'live' : 'open'}
              value={checked ? 1 : 0}
              options={WIRE}
            />
          </button>
        )}
      />
      <label htmlFor={inputId}>{children}</label>
    </div>
  )
}
