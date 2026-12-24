import { Tooltip as Base } from '@base-ui/react/tooltip'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { useDotwork } from '../look/provider'
import './tooltip.css'

/**
 * To give a button both a hint and a popup, the Tooltip goes inside the popup's trigger:
 * `<Menu trigger={<Tooltip content="Actions"><Button aria-label="Actions">…</Button></Tooltip>} />`.
 * Dialog, Popover and the other popups work the same way. The other nesting does not.
 */
export interface TooltipProps
  extends Omit<ComponentProps<'button'>, 'className' | 'content' | 'children'> {
  /**
   * A short hint. It is only seen: screen readers and touch users do not get it, so it is not a
   * label. An icon-only button still needs its own `aria-label`, matching this text.
   */
  content: ReactNode
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  /** Milliseconds of hover before it shows. Keyboard focus shows it at once. */
  delay?: number | undefined
  /** Goes on the hint. Every other prop goes on the element it is about. */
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
  const { portal } = useDotwork()
  // A trigger around this one passes its ARIA and handlers in here. While its popup is open the
  // hint would only cover it.
  const expanded = rest['aria-expanded'] === true || rest['aria-expanded'] === 'true'
  return (
    <Base.Root disabled={expanded}>
      <Base.Trigger {...rest} delay={delay} render={children} />
      <Base.Portal container={portal}>
        <Base.Positioner
          className="dw-tooltip-positioner"
          side={side}
          sideOffset={8}
          collisionPadding={8}
        >
          <Base.Popup className={className ? `dw-tooltip ${className}` : 'dw-tooltip'}>
            {content}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
