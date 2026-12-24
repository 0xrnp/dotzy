import { Popover as Base } from '@base-ui/react/popover'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { useDotwork } from '../look/provider'
import './popover.css'

export interface PopoverProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'title' | 'children'> {
  /** A button that opens the popover. */
  trigger: ReactElement
  /** Names the popover. Without it, pass `aria-label`. */
  title?: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  align?: 'start' | 'center' | 'end' | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  className?: string | undefined
  children?: ReactNode
}

export function Popover({
  trigger,
  title,
  side = 'bottom',
  align = 'center',
  open,
  defaultOpen,
  onOpenChange,
  className,
  children,
  ...rest
}: PopoverProps) {
  const { portal } = useDotwork()
  return (
    <Base.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <Base.Trigger render={trigger} />
      <Base.Portal container={portal}>
        <Base.Positioner
          className="dw-popover-positioner"
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={8}
        >
          <Base.Popup {...rest} className={className ? `dw-popover ${className}` : 'dw-popover'}>
            {title ? <Base.Title className="dw-popover-title">{title}</Base.Title> : null}
            {children}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
