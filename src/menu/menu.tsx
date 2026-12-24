import { Menu as Base } from '@base-ui/react/menu'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { useLook } from '../look/provider'
import './menu.css'

export interface MenuAction {
  /** Also the item's identity, so keep it unique within its menu. */
  label: string
  onSelect: () => void
  disabled?: boolean | undefined
  /** For actions that destroy something. */
  danger?: boolean | undefined
  /** Shown beside the label. The menu does not bind the key. */
  shortcut?: string | undefined
  separator?: never
  items?: never
}

export interface MenuSeparator {
  separator: true
  items?: never
}

interface MenuSubmenu {
  label: string
  items: readonly (MenuAction | MenuSeparator)[]
  disabled?: boolean | undefined
  separator?: never
}

export type MenuItem = MenuAction | MenuSeparator | MenuSubmenu

export interface MenuProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'children'> {
  /** A button that opens the menu. */
  trigger: ReactElement
  items: readonly MenuItem[]
  side?: 'top' | 'right' | 'bottom' | 'left' | undefined
  align?: 'start' | 'center' | 'end' | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  emptyText?: ReactNode
  className?: string | undefined
}

export function Menu({
  trigger,
  items,
  side = 'bottom',
  align = 'start',
  open,
  defaultOpen,
  onOpenChange,
  emptyText = 'No actions',
  className,
  ...rest
}: MenuProps) {
  const { portal } = useLook()

  const list = (entries: readonly MenuItem[]): ReactNode => {
    let separators = 0
    if (entries.length === 0) {
      return (
        <Base.Item className="ww-menu-item" disabled>
          {emptyText}
        </Base.Item>
      )
    }
    return entries.map((item) => {
      if (item.separator) {
        separators += 1
        return <Base.Separator key={`separator ${separators}`} className="ww-menu-separator" />
      }
      if (item.items) {
        return (
          <Base.SubmenuRoot key={item.label} disabled={item.disabled ?? false}>
            <Base.SubmenuTrigger className="ww-menu-item" label={item.label}>
              <span>{item.label}</span>
              <span className="ww-menu-aside" aria-hidden="true">
                ›
              </span>
            </Base.SubmenuTrigger>
            <Base.Portal container={portal}>
              <Base.Positioner className="ww-menu-positioner" sideOffset={2} collisionPadding={8}>
                <Base.Popup className="ww-menu">{list(item.items)}</Base.Popup>
              </Base.Positioner>
            </Base.Portal>
          </Base.SubmenuRoot>
        )
      }
      return (
        <Base.Item
          key={item.label}
          className="ww-menu-item"
          label={item.label}
          disabled={item.disabled ?? false}
          data-danger={item.danger || undefined}
          onClick={item.onSelect}
        >
          <span>{item.label}</span>
          {item.shortcut ? <kbd className="ww-menu-aside">{item.shortcut}</kbd> : null}
        </Base.Item>
      )
    })
  }

  return (
    <Base.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <Base.Trigger render={trigger} />
      <Base.Portal container={portal}>
        <Base.Positioner
          className="ww-menu-positioner"
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={8}
        >
          <Base.Popup {...rest} className={className ? `ww-menu ${className}` : 'ww-menu'}>
            {list(items)}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
