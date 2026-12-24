import { ContextMenu as Base } from '@base-ui/react/context-menu'
import { type ComponentProps, type KeyboardEvent, type ReactNode, useRef } from 'react'
import { useDotwork } from '../look/provider'
import type { MenuItem } from '../menu'
import { menuItems } from '../menu/items'
import '../menu/menu.css'
import './context-menu.css'

export interface ContextMenuProps
  extends Omit<ComponentProps<typeof Base.Trigger>, 'className' | 'children'> {
  items: readonly MenuItem[]
  /**
   * The area the menu belongs to. It takes focus so the keyboard can open the menu; pass
   * `tabIndex={-1}` if something inside takes focus already, and `aria-label` to name it.
   * A context menu is hidden, so offer its actions somewhere visible too.
   */
  children: ReactNode
  disabled?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  emptyText?: ReactNode
  className?: string | undefined
}

export function ContextMenu({
  items,
  children,
  disabled = false,
  onOpenChange,
  emptyText = 'No actions',
  className,
  onKeyDown,
  ...rest
}: ContextMenuProps) {
  const { portal } = useDotwork()
  const origin = useRef<HTMLElement | null>(null)

  // Not every platform turns these keys into a `contextmenu` event, so it is sent from here.
  const openByKey = (event: KeyboardEvent<HTMLDivElement>) => {
    const asked = event.key === 'ContextMenu' || (event.shiftKey && event.key === 'F10')
    // A submenu's keys bubble here through React although its popup is elsewhere.
    const target = event.target
    if (!asked || !(target instanceof HTMLElement) || !event.currentTarget.contains(target)) return
    event.preventDefault()
    const box = target.getBoundingClientRect()
    target.dispatchEvent(
      new MouseEvent('contextmenu', {
        bubbles: true,
        cancelable: true,
        clientX: box.left + Math.min(box.width / 2, 24),
        clientY: box.top + Math.min(box.height / 2, 24),
      }),
    )
  }

  return (
    <Base.Root
      disabled={disabled}
      onOpenChange={(next, details) => {
        if (next && document.activeElement instanceof HTMLElement) {
          origin.current = document.activeElement
        }
        onOpenChange?.(next, details)
      }}
    >
      <Base.Trigger
        role="group"
        tabIndex={disabled ? -1 : 0}
        {...rest}
        className={className ? `dw-context-area ${className}` : 'dw-context-area'}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          if (!event.defaultPrevented) openByKey(event)
        }}
      >
        {children}
      </Base.Trigger>
      <Base.Portal container={portal}>
        <Base.Positioner className="dw-menu-positioner" collisionPadding={8}>
          <Base.Popup className="dw-menu" finalFocus={() => origin.current ?? true}>
            {menuItems(items, emptyText, portal)}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
