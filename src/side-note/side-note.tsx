import { type ComponentPropsWithoutRef, type ReactNode, useId, useState } from 'react'
import { useLive } from '../look/use-live'
import './side-note.css'

export interface SideNoteProps extends ComponentPropsWithoutRef<'span'> {
  /** Keep it to text, links and code. It sits inside a paragraph. */
  children: ReactNode
  label?: string | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
}

/**
 * A note in the margin when a container named `dz-notes` is wide enough, as in `Article`.
 * Otherwise a mark that opens it in place. Spans only, because it lives inside a paragraph.
 */
export function SideNote({
  children,
  label = 'Side note',
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  className,
  ...rest
}: SideNoteProps) {
  const live = useLive()
  const [own, setOwn] = useState(defaultOpen)
  const open = controlled ?? own
  const id = useId()
  return (
    <span
      {...rest}
      className={className ? `dz-aside ${className}` : 'dz-aside'}
      data-live={live || undefined}
      data-open={open || undefined}
    >
      <span className="dz-aside-mark">
        <span className="dz-aside-ref" aria-hidden="true" />
        {live ? (
          <button
            type="button"
            className="dz-aside-toggle"
            aria-expanded={open}
            aria-controls={id}
            aria-label={label}
            onClick={() => {
              setOwn(!open)
              onOpenChange?.(!open)
            }}
          />
        ) : null}
      </span>
      <span id={id} className="dz-aside-note" role="note" aria-label={label}>
        {children}
      </span>
    </span>
  )
}
