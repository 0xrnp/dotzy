import { Separator as Base } from '@base-ui/react/separator'
import { type ComponentProps, type ReactNode, useId } from 'react'
import './separator.css'

export interface SeparatorProps
  extends Omit<ComponentProps<typeof Base>, 'className' | 'children'> {
  className?: string | undefined
  /** Text in the middle of the line. It also names the separator. */
  label?: ReactNode
}

export function Separator({
  label,
  className,
  orientation = 'horizontal',
  ...rest
}: SeparatorProps) {
  const id = useId()
  return (
    <Base
      {...(label ? { 'aria-labelledby': id } : {})}
      {...rest}
      orientation={orientation}
      className={className ? `dw-separator ${className}` : 'dw-separator'}
    >
      {label ? <span id={id}>{label}</span> : null}
    </Base>
  )
}
