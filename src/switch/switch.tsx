import { Switch as BaseSwitch } from '@base-ui/react/switch'
import { type ComponentProps, type ReactNode, useId } from 'react'
import './switch.css'

export interface SwitchProps
  extends Omit<ComponentProps<typeof BaseSwitch.Root>, 'className' | 'children' | 'render'> {
  className?: string | undefined
  /** The label. Pressing it toggles the switch. */
  children?: ReactNode
}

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
        render={<button type="button" />}
      >
        <BaseSwitch.Thumb className="ww-switch-thumb" />
      </BaseSwitch.Root>
      <label htmlFor={inputId}>{children}</label>
    </div>
  )
}
