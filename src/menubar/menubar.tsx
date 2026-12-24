import { Menubar as Base } from '@base-ui/react/menubar'
import type { ComponentProps, ReactNode } from 'react'
import { Menu, type MenuItem } from '../menu'
import './menubar.css'

export interface MenubarMenu {
  /** Also the menu's identity, so keep it unique within the bar. */
  label: string
  items: readonly MenuItem[]
  disabled?: boolean | undefined
}

export interface MenubarProps extends Omit<ComponentProps<typeof Base>, 'className' | 'children'> {
  className?: string | undefined
  menus: readonly MenubarMenu[]
  /** Names the bar for assistive technology. */
  label?: string | undefined
  emptyText?: ReactNode
}

export function Menubar({
  menus,
  label = 'Menu',
  emptyText,
  disabled = false,
  className,
  ...rest
}: MenubarProps) {
  return (
    <Base
      {...rest}
      aria-label={label}
      disabled={disabled}
      className={className ? `ww-menubar ${className}` : 'ww-menubar'}
    >
      {menus.map((menu) => (
        <Menu
          key={menu.label}
          items={menu.items}
          emptyText={emptyText}
          trigger={
            <button
              type="button"
              className="ww-menubar-trigger"
              disabled={disabled || menu.disabled}
            >
              {menu.label}
            </button>
          }
        />
      ))}
    </Base>
  )
}
