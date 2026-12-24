import { Tooltip as Base } from '@base-ui/react/tooltip'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { useLook } from '../look/provider'
import './tooltip.css'

export interface TooltipProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'content' | 'children'> {
  /**
   * A short hint. It is only seen: screen readers and touch users do not get it, so it is not a
   * label. An icon-only button still needs its own `aria-label`, matching this text.
   */
  content: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  /** Milliseconds of hover before it shows. Keyboard focus shows it at once. */
  delay?: number | undefined
  className?: string | undefined
  /** The element the hint is about, usually a button. */
  children: ReactElement
}

export function Tooltip({
  content,
  side = 'top',
  delay = 500,
  className,
  children,
  ...rest
}: TooltipProps) {
  const { portal } = useLook()
  return (
    <Base.Root>
      <Base.Trigger delay={delay} render={children} />
      <Base.Portal container={portal}>
        <Base.Positioner
          className="ww-tooltip-positioner"
          side={side}
          sideOffset={8}
          collisionPadding={8}
        >
          <Base.Popup {...rest} className={className ? `ww-tooltip ${className}` : 'ww-tooltip'}>
            {content}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
