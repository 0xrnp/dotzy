import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { type ComponentProps, type ReactNode, useId } from 'react'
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

export function Switch({ children, className, id, ...rest }: SwitchProps) {
  const ownId = useId()
  const inputId = id ?? ownId
  return (
    <div className={className ? `ww-switch ${className}` : 'ww-switch'}>
      <BaseSwitch.Root
        {...rest}
        id={inputId}
        className="ww-switch-control"
        nativeButton
        render={(props, { checked }) => (
          <button {...props} type="button">
            <Wire
              className="ww-switch-wire"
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
