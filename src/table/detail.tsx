import { type ReactNode, useLayoutEffect, useRef } from 'react'
import { Icon } from '../look/icon'

interface OpenerProps {
  label: string
  open: boolean
  /** The id of the row under it. */
  controls: string
  onPress: () => void
}

/** The button before the name of a row that shows what stands under it. */
export function Opener({ label, open, controls, onPress }: OpenerProps) {
  return (
    <button
      type="button"
      className="dz-table-open"
      aria-label={label}
      aria-expanded={open}
      aria-controls={open ? controls : undefined}
      onClick={onPress}
    >
      <Icon name="right" />
    </button>
  )
}

interface DetailProps {
  id: string
  columns: number
  /** Someone has just opened it, so it makes room for itself. One that was open is simply there. */
  opening: boolean
  onOpened: () => void
  children: ReactNode
}

/** What stands under a row, in a row of its own. */
export function Detail({ id, columns, opening, onOpened, children }: DetailProps) {
  const ref = useRef<HTMLTableRowElement>(null)

  // A button in it may close it. Focus in it would be lost to the page.
  useLayoutEffect(() => {
    const row = ref.current
    return () => {
      if (!row?.contains(document.activeElement)) return
      const opener = row.previousElementSibling?.querySelector<HTMLElement>('.dz-table-open')
      queueMicrotask(() => {
        if (!row.isConnected && document.activeElement === document.body) opener?.focus()
      })
    }
  }, [])

  return (
    <tr ref={ref} id={id} className="dz-table-detail">
      <td colSpan={columns}>
        <div
          className="dz-table-room"
          data-opening={opening || undefined}
          onAnimationEnd={(event) => {
            if (event.target === event.currentTarget) onOpened()
          }}
        >
          <div className="dz-table-under">
            <div>{children}</div>
          </div>
        </div>
      </td>
    </tr>
  )
}
