import { PreviewCard as Base } from '@base-ui/react/preview-card'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { useDotwork } from '../look/provider'
import './hover-card.css'

export interface HoverCardProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'children'> {
  /** A link, such as `<a href="/people/maya">Maya</a>` or a router link. */
  trigger: ReactElement
  /**
   * A preview of what the link leads to. Only people who hover with a mouse or focus with a
   * keyboard see it; screen readers and touch screens do not. It must never be the only way to
   * reach anything: put all of it, and every action, on the linked page too.
   */
  children: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  align?: 'start' | 'center' | 'end' | undefined
  /** Milliseconds of hover before it shows. */
  delay?: number | undefined
  /** Milliseconds before it hides, so the pointer can travel onto it. */
  closeDelay?: number | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  className?: string | undefined
}

export function HoverCard({
  trigger,
  children,
  side = 'bottom',
  align = 'center',
  delay = 500,
  closeDelay = 300,
  open,
  defaultOpen,
  onOpenChange,
  className,
  ...rest
}: HoverCardProps) {
  const { portal } = useDotwork()
  return (
    <Base.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <Base.Trigger
        className="dw-hover-card-link"
        delay={delay}
        closeDelay={closeDelay}
        render={trigger}
      />
      <Base.Portal container={portal}>
        <Base.Positioner
          className="dw-hover-card-positioner"
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={8}
        >
          <Base.Popup
            {...rest}
            className={className ? `dw-hover-card ${className}` : 'dw-hover-card'}
          >
            {children}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
