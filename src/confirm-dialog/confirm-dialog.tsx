import { AlertDialog as Base } from '@base-ui/react/alert-dialog'
import { type ComponentProps, type ReactElement, type ReactNode, useRef } from 'react'
import { Button } from '../button'
import { HoldButton } from '../hold-button'
import { useDotwork } from '../look/provider'
import '../dialog/dialog.css'
import './confirm-dialog.css'

export interface ConfirmDialogProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'title' | 'children'> {
  /** A button that opens the dialog. Leave it out to control `open` yourself. */
  trigger?: ReactElement | undefined
  title: ReactNode
  description?: ReactNode
  confirmLabel?: ReactNode
  cancelLabel?: ReactNode
  /** The dialog closes when this ends. If it throws or rejects, it stays open and says so. */
  onConfirm: () => unknown
  /** Called with what `onConfirm` threw. Without it the error goes to the global error handler. */
  onConfirmError?: ((error: unknown) => void) | undefined
  busyLabel?: ReactNode
  failedLabel?: ReactNode
  /** For actions that destroy something. Focus starts on cancel. */
  danger?: boolean | undefined
  /** Confirm by holding the button, see HoldButton. */
  hold?: boolean | undefined
  holdingLabel?: ReactNode
  againLabel?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  className?: string | undefined
  children?: ReactNode
}

export function ConfirmDialog({
  trigger,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  onConfirm,
  onConfirmError,
  busyLabel = confirmLabel,
  failedLabel,
  danger = false,
  hold = false,
  holdingLabel,
  againLabel,
  open,
  defaultOpen,
  onOpenChange,
  className,
  children,
  ...rest
}: ConfirmDialogProps) {
  const { portal } = useDotwork()
  const actions = useRef<Base.Root.Actions>(null)
  const cancel = useRef<HTMLButtonElement>(null)
  const footer = useRef<HTMLDivElement>(null)
  const pending = useRef(false)

  const confirm = async ({ signal }: { signal: AbortSignal }) => {
    pending.current = true
    try {
      await onConfirm()
    } finally {
      pending.current = false
    }
    // Aborted means this dialog is already gone, and another may be open in its place.
    if (!signal.aborted) actions.current?.close()
  }
  const confirmProps = {
    className: 'dw-confirm-action',
    busyLabel,
    failedLabel,
    onRunError: onConfirmError,
  }

  return (
    <Base.Root
      actionsRef={actions}
      open={open}
      defaultOpen={defaultOpen}
      onOpenChange={(next, details) => {
        // The work cannot be called back, so nothing but its end closes the dialog.
        if (!next && pending.current && details.reason !== 'imperative-action') {
          details.cancel()
          return
        }
        onOpenChange?.(next, details)
      }}
    >
      {trigger ? <Base.Trigger render={trigger} /> : null}
      <Base.Portal container={portal}>
        <Base.Backdrop className="dw-dialog-backdrop" />
        <Base.Popup
          initialFocus={
            danger ? cancel : () => footer.current?.querySelector<HTMLElement>('.dw-confirm-action')
          }
          {...rest}
          className={className ? `dw-dialog dw-confirm ${className}` : 'dw-dialog dw-confirm'}
          data-danger={danger || undefined}
        >
          <Base.Title className="dw-dialog-title">{title}</Base.Title>
          <div className="dw-dialog-body">
            {description ? (
              <Base.Description className="dw-dialog-description">{description}</Base.Description>
            ) : null}
            {children}
          </div>
          <div className="dw-dialog-footer" ref={footer}>
            <Base.Close ref={cancel} render={<Button variant="quiet" />}>
              {cancelLabel}
            </Base.Close>
            {hold ? (
              <HoldButton
                {...confirmProps}
                holdingLabel={holdingLabel}
                againLabel={againLabel}
                onHeld={confirm}
              >
                {confirmLabel}
              </HoldButton>
            ) : (
              <Button {...confirmProps} run={confirm}>
                {confirmLabel}
              </Button>
            )}
          </div>
        </Base.Popup>
      </Base.Portal>
    </Base.Root>
  )
}
