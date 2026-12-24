import { type ReactNode, useId, useState } from 'react'
import { useLive } from '../article/use-live'
import './side-note.css'

export interface SideNoteProps {
  /** Keep it to text, links and code. It sits inside a paragraph. */
  children: ReactNode
  label?: string | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  className?: string | undefined
}

/**
 * A note in the margin when a container named `ww-notes` is wide enough, as in `Article`.
 * Otherwise a mark that opens it in place. Spans only, because it lives inside a paragraph.
 */
export function SideNote({
  children,
  label = 'Side note',
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  className,
}: SideNoteProps) {
  const live = useLive()
  const [own, setOwn] = useState(defaultOpen)
  const open = controlled ?? own
  const id = useId()
  return (
    <span
      className={className ? `ww-aside ${className}` : 'ww-aside'}
      data-live={live || undefined}
      data-open={open || undefined}
    >
      {live ? (
        <button
          type="button"
          className="ww-aside-toggle"
          aria-expanded={open}
          aria-controls={id}
          aria-label={label}
          onClick={() => {
            setOwn(!open)
            onOpenChange?.(!open)
          }}
        />
      ) : null}
      <span className="ww-aside-ref" aria-hidden="true" />
      <span id={id} className="ww-aside-note" role="note" aria-label={label}>
        {children}
      </span>
    </span>
  )
}
