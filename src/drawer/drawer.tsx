import { Drawer as Base } from '@base-ui/react/drawer'
import { type ComponentProps, type ReactElement, type ReactNode, useRef } from 'react'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import './drawer.css'

export interface DrawerProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'title' | 'children'> {
  /** A button that opens the drawer. Leave it out to control `open` yourself. */
  trigger?: ReactElement | undefined
  title: ReactNode
  description?: ReactNode
  /** The edge it comes from. A swipe back to that edge closes it on a touch screen. */
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  /**
   * Buttons that stay in view under the content. Pass a function to get `close`. After async work,
   * check the task's signal first, so a late answer cannot close a drawer that was opened again.
   */
  footer?: ReactNode | ((close: () => void) => ReactNode)
  /** When false, Escape, swipes, outside presses and the close button are gone. Give a footer button. */
  dismissible?: boolean | undefined
  closeLabel?: string | undefined
  className?: string | undefined
  children?: ReactNode
}

const SWIPE = { top: 'up', right: 'right', bottom: 'down', left: 'left' } as const
// Ways of leaving that a drawer which cannot be dismissed refuses.
const DISMISSALS = new Set(['escape-key', 'focus-out', 'swipe', 'close-watcher'])

// A scrolling region with nothing to focus cannot be scrolled by keyboard in every browser.
function reachScroll(body: HTMLDivElement | null) {
  if (!body || body.scrollHeight <= body.clientHeight) return
  if (!body.querySelector('a[href], button, input, select, textarea, [tabindex]')) body.tabIndex = 0
}

export function Drawer({
  trigger,
  title,
  description,
  side = 'right',
  open,
  defaultOpen,
  onOpenChange,
  footer,
  dismissible = true,
  closeLabel = 'Close',
  className,
  children,
  ...rest
}: DrawerProps) {
  const { portal } = useDotwork()
  const actions = useRef<Base.Root.Actions>(null)
  const close = () => actions.current?.close()

  return (
    <Base.Root
      actionsRef={actions}
      swipeDirection={SWIPE[side]}
      open={open}
      defaultOpen={defaultOpen}
      disablePointerDismissal={!dismissible}
      onOpenChange={(next, details) => {
        if (!dismissible && DISMISSALS.has(details.reason)) {
          details.cancel()
          return
        }
        onOpenChange?.(next, details)
      }}
    >
      {trigger ? <Base.Trigger render={trigger} /> : null}
      <Base.Portal container={portal}>
        <Base.Backdrop className="dw-drawer-backdrop" />
        <Base.Viewport className="dw-drawer-viewport" data-side={side}>
          <Base.Popup
            {...rest}
            className={className ? `dw-drawer ${className}` : 'dw-drawer'}
            data-side={side}
          >
            {side === 'bottom' && dismissible ? (
              <span className="dw-drawer-grip" aria-hidden="true" />
            ) : null}
            <Base.Title className="dw-drawer-title" data-closable={dismissible || undefined}>
              {title}
            </Base.Title>
            {/* Content lets a mouse select text without starting a swipe. */}
            <Base.Content className="dw-drawer-body" ref={reachScroll}>
              {description ? (
                <Base.Description className="dw-drawer-description">{description}</Base.Description>
              ) : null}
              {children}
            </Base.Content>
            {footer ? (
              <div className="dw-drawer-footer">
                {typeof footer === 'function' ? footer(close) : footer}
              </div>
            ) : null}
            {/* Last in the DOM, so focus starts on the content and not on this. */}
            {dismissible ? (
              <Base.Close className="dw-drawer-close" aria-label={closeLabel}>
                <Icon name="close" />
              </Base.Close>
            ) : null}
          </Base.Popup>
        </Base.Viewport>
      </Base.Portal>
    </Base.Root>
  )
}
