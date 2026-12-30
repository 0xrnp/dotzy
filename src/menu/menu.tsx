import { Menu as Base } from '@base-ui/react/menu'
import type { ComponentProps, ReactElement, ReactNode } from 'react'
import { useDotzy } from '../look/provider'
import { menuItems } from './items'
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

/** Something that is on or off. The menu stays open after a press. */
export interface MenuCheck {
  /** Also the item's identity, so keep it unique within its menu. */
  label: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
  disabled?: boolean | undefined
  /** Shown beside the label. The menu does not bind the key. */
  shortcut?: string | undefined
  separator?: never
  items?: never
}

export interface MenuOption {
  /** Unique within its choice. */
  value: string
  label: string
  disabled?: boolean | undefined
  /** Shown beside the label. The menu does not bind the key. */
  shortcut?: string | undefined
}

/** One of several. The menu stays open after a press. */
export interface MenuChoice {
  /** Shown above the options, and names them. Keep it unique within its menu. */
  label: string
  /** `null` while nothing is chosen. */
  value: string | null
  onValueChange: (value: string) => void
  options: readonly MenuOption[]
  disabled?: boolean | undefined
  separator?: never
  items?: never
}

interface MenuSubmenu<Item> {
  label: string
  items: readonly Item[]
  disabled?: boolean | undefined
  separator?: never
}

export type MenuItem = MenuAction | MenuSeparator | MenuSubmenu<MenuAction | MenuSeparator>

/** Everything that a menu can hold: a `MenuItem`, or something that people set in it. */
export type MenuEntry =
  | MenuAction
  | MenuCheck
  | MenuChoice
  | MenuSeparator
  | MenuSubmenu<MenuAction | MenuCheck | MenuChoice | MenuSeparator>

export interface MenuProps
  extends Omit<ComponentProps<typeof Base.Popup>, 'className' | 'children'> {
  /** A button that opens the menu. */
  trigger: ReactElement
  items: readonly MenuEntry[]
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
  const { portal } = useDotzy()

  return (
    <Base.Root open={open} defaultOpen={defaultOpen} onOpenChange={onOpenChange}>
      <Base.Trigger render={trigger} />
      <Base.Portal container={portal}>
        <Base.Positioner
          className="dz-menu-positioner"
          side={side}
          align={align}
          sideOffset={8}
          collisionPadding={8}
        >
          <Base.Popup {...rest} className={className ? `dz-menu ${className}` : 'dz-menu'}>
            {menuItems(items, emptyText, portal)}
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
