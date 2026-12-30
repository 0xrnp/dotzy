import { Menubar as Base } from '@base-ui/react/menubar'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { Menu, type MenuEntry } from '../menu'
import { Wire } from '../wire'
import './menubar.css'

export interface MenubarMenu {
  /** Also the menu's identity, so keep it unique within the bar. */
  label: string
  items: readonly MenuEntry[]
  disabled?: boolean | undefined
}

export interface MenubarProps extends Omit<ComponentProps<typeof Base>, 'className' | 'children'> {
  className?: string | undefined
  /** Each with a name and its items. */
  menus: readonly MenubarMenu[]
  /** Names the bar for assistive technology. */
  label?: string | undefined
  emptyText?: ReactNode
}

const WIRE = { taper: false, swell: 0.4, glow: 0 } as const

export function Menubar({
  menus,
  label = 'Menu',
  emptyText,
  disabled = false,
  className,
  ...rest
}: MenubarProps) {
  const [open, setOpen] = useState<string>()
  return (
    <Base
      {...rest}
      aria-label={label}
      disabled={disabled}
      className={className ? `dz-menubar ${className}` : 'dz-menubar'}
    >
      {menus.map((menu) => (
        <Menu
          key={menu.label}
          items={menu.items}
          emptyText={emptyText}
          onOpenChange={(next) =>
            // Another menu may already be open by the time this one says it closed.
            setOpen((now) => (next ? menu.label : now === menu.label ? undefined : now))
          }
          trigger={
            <button
              type="button"
              className="dz-menubar-trigger"
              disabled={disabled || menu.disabled}
            >
              {menu.label}
              <Wire
                className="dz-menubar-wire"
                signal={open === menu.label ? 'lit' : 'idle'}
                options={WIRE}
              />
            </button>
          }
        />
      ))}
    </Base>
  )
}
