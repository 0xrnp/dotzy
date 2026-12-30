import { Popover } from '@base-ui/react/popover'
import { type ReactNode, useImperativeHandle, useRef, useState } from 'react'
import { Button, type ButtonProps, type ButtonTask } from '../button'
import { useDotzy } from '../look/provider'
import { write } from './write'
import '../popover/popover.css'
import './copy-button.css'

export interface CopyButtonProps extends Omit<ButtonProps, 'value' | 'run' | 'onRunError'> {
  /**
   * The text to copy, or a function that makes it, also with a promise. It is called only when the
   * button is pressed. When the browser refuses to copy, the text is shown.
   */
  value: string | (() => string | Promise<string>)
  children?: ReactNode
  doneLabel?: ReactNode
  failedLabel?: ReactNode
  /** Called with the text once it was copied, also by hand. */
  onCopied?: ((text: string) => void) | undefined
  /**
   * Called when it was not copied: the text could not be made, or the browser refused and nobody
   * copied it by hand. Without it, only an error of `value` goes to the global error handler.
   */
  onCopyError?: ((error: unknown) => void) | undefined
  /** Said above the text when the browser refuses to copy it. */
  refusedText?: ReactNode
  /** Names the text that is shown then. */
  textLabel?: string | undefined
}

class Refused extends Error {}

interface Offer {
  text: string
  /** Ends the wait. */
  settle: (copied: boolean) => void
}

/** Copies a text and says so. */
export function CopyButton({
  value,
  children = 'Copy',
  variant = 'quiet',
  size = 'small',
  doneLabel = 'Copied',
  failedLabel = 'Not copied',
  disabled = false,
  onCopied,
  onCopyError,
  refusedText = 'The browser did not allow it. Copy it from here.',
  textLabel = 'Text to copy',
  ref,
  ...rest
}: CopyButtonProps) {
  const { portal } = useDotzy()
  const button = useRef<HTMLElement>(null)
  useImperativeHandle(ref, () => button.current as HTMLElement, [])
  const box = useRef<HTMLTextAreaElement>(null)
  /** The text to copy by hand. It stays while the popover closes. */
  const [offer, setOffer] = useState<Offer>()
  const [open, setOpen] = useState(false)

  const copy = async ({ signal, report }: ButtonTask) => {
    const { text, refused } = await write(value)
    if (refused !== undefined && !signal.aborted) {
      // It waits for a person now, and only work keeps moving.
      report(0.5)
      const copied = await new Promise<boolean>((settle) => {
        setOffer({ text, settle })
        setOpen(true)
      })
      if (!copied) throw new Refused('The clipboard was refused', { cause: refused })
    }
    if (!signal.aborted) onCopied?.(text)
  }
  const close = (copied: boolean) => {
    offer?.settle(copied)
    setOpen(false)
  }

  return (
    <>
      <Button
        {...rest}
        ref={button}
        variant={variant}
        size={size}
        // There is nothing to copy.
        disabled={disabled || value === ''}
        run={copy}
        doneLabel={doneLabel}
        failedLabel={failedLabel}
        onRunError={(error) => {
          const reason = error instanceof Refused ? error.cause : error
          if (onCopyError) onCopyError(reason)
          else if (reason === error) reportError(error)
        }}
      >
        {children}
      </Button>
      <Popover.Root open={open} onOpenChange={(next) => next || close(false)}>
        <Popover.Portal container={portal}>
          <Popover.Positioner
            className="dz-popover-positioner"
            anchor={button}
            sideOffset={12}
            collisionPadding={8}
          >
            <Popover.Popup
              className="dz-popover dz-copy-button-offer"
              initialFocus={box}
              finalFocus={button}
            >
              <Popover.Title className="dz-popover-title">{refusedText}</Popover.Title>
              <textarea
                ref={box}
                className="dz-copy-button-text"
                aria-label={textLabel}
                readOnly
                rows={Math.min(6, (offer?.text ?? '').split('\n', 6).length + 1)}
                value={offer?.text ?? ''}
                onFocus={(event) => event.currentTarget.select()}
                onCopy={({ currentTarget: { selectionStart, selectionEnd, value: all } }) => {
                  // The browser copies after this event, from a text that must still be there.
                  if (selectionEnd - selectionStart === all.length) setTimeout(close, 0, true)
                }}
              />
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>
    </>
  )
}
