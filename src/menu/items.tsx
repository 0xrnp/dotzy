import { Menu as Base } from '@base-ui/react/menu'
import type { ReactNode } from 'react'
import { Icon } from '../look/icon'
import type { MenuItem } from './menu'

/** The rows of a menu. ContextMenu draws them too, because Base UI gives both the same parts. */
export function menuItems(
  entries: readonly MenuItem[],
  emptyText: ReactNode,
  portal: HTMLElement | null | undefined,
): ReactNode {
  let separators = 0
  if (entries.length === 0) {
    return (
      <Base.Item className="dz-menu-item" disabled>
        {emptyText}
      </Base.Item>
    )
  }
  return entries.map((item) => {
    if (item.separator) {
      separators += 1
      return <Base.Separator key={`separator ${separators}`} className="dz-menu-separator" />
    }
    if (item.items) {
      return (
        <Base.SubmenuRoot key={item.label} disabled={item.disabled ?? false}>
          <Base.SubmenuTrigger className="dz-menu-item" label={item.label}>
            <span>{item.label}</span>
            <span className="dz-menu-aside" aria-hidden="true">
              <Icon name="right" />
            </span>
          </Base.SubmenuTrigger>
          <Base.Portal container={portal}>
            <Base.Positioner className="dz-menu-positioner" sideOffset={2} collisionPadding={8}>
              <Base.Popup className="dz-menu">
                {menuItems(item.items, emptyText, portal)}
              </Base.Popup>
            </Base.Positioner>
          </Base.Portal>
        </Base.SubmenuRoot>
      )
    }
    return (
      <Base.Item
        key={item.label}
        className="dz-menu-item"
        label={item.label}
        disabled={item.disabled ?? false}
        data-danger={item.danger || undefined}
        onClick={item.onSelect}
      >
        <span>{item.label}</span>
        {item.shortcut ? <kbd className="dz-menu-aside">{item.shortcut}</kbd> : null}
      </Base.Item>
    )
  })
}
