import { Dialog as Base } from '@base-ui/react/dialog'
import { type ComponentProps, type ReactElement, type ReactNode, useRef } from 'react'
import { Icon } from '../look/icon'
import { useDotzy } from '../look/provider'
import './dialog.css'

export interface DialogProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'title' | 'children'> {
  /** A button that opens the dialog. Leave it out to control `open` yourself. */
  trigger?: ReactElement | undefined
  title: ReactNode
  description?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  /**
   * Buttons that stay in view under the content. Pass a function to get `close`. After async work,
   * check the task's signal first, so a late answer cannot close a dialog that was opened again:
   * `(close) => <Button run={async ({ signal }) => { await save(); if (!signal.aborted) close() }} />`
   */
  footer?: ReactNode | ((close: () => void) => ReactNode)
  /** When false, Escape, an outside press and the close button are gone. Give a footer button. */
  dismissible?: boolean | undefined
  closeLabel?: string | undefined
  className?: string | undefined
  children?: ReactNode
}

// A scrolling region with nothing to focus cannot be scrolled by keyboard in every browser.
function reachScroll(body: HTMLDivElement | null) {
  if (!body || body.scrollHeight <= body.clientHeight) return
  if (!body.querySelector('a[href], button, input, select, textarea, [tabindex]')) body.tabIndex = 0
}

export function Dialog({
  trigger,
  title,
  description,
  open,
  defaultOpen,
  onOpenChange,
  footer,
  dismissible = true,
  closeLabel = 'Close',
  className,
  children,
  ...rest
}: DialogProps) {
  const { portal } = useDotzy()
  const actions = useRef<Base.Root.Actions>(null)
  const close = () => actions.current?.close()

  return (
    <Base.Root
      actionsRef={actions}
      open={open}
      defaultOpen={defaultOpen}
      disablePointerDismissal={!dismissible}
      onOpenChange={(next, details) => {
        if (!dismissible && (details.reason === 'escape-key' || details.reason === 'focus-out')) {
          details.cancel()
          return
        }
        onOpenChange?.(next, details)
      }}
    >
      {trigger ? <Base.Trigger render={trigger} /> : null}
      <Base.Portal container={portal}>
        <Base.Backdrop className="dz-dialog-backdrop" />
        <Base.Popup {...rest} className={className ? `dz-dialog ${className}` : 'dz-dialog'}>
          <Base.Title className="dz-dialog-title" data-closable={dismissible || undefined}>
            {title}
          </Base.Title>
          <div className="dz-dialog-body" ref={reachScroll}>
            {description ? (
              <Base.Description className="dz-dialog-description">{description}</Base.Description>
            ) : null}
            {children}
          </div>
          {footer ? (
            <div className="dz-dialog-footer">
              {typeof footer === 'function' ? footer(close) : footer}
            </div>
          ) : null}
          {/* Last in the DOM, so focus starts on the content and not on this. */}
          {dismissible ? (
            <Base.Close className="dz-dialog-close" aria-label={closeLabel}>
              <Icon name="close" />
            </Base.Close>
          ) : null}
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  )
}
