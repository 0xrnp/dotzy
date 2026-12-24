import { NavigationMenu as Base } from '@base-ui/react/navigation-menu'
import { type ComponentProps, type ReactNode, useState } from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Icon } from '../look/icon'
import { useLook } from '../look/provider'
import { Wire } from '../wire'
import './navigation-menu.css'

export interface NavigationMenuLink {
  label: string
  href: string
  description?: string | undefined
}

export type NavigationMenuEntry =
  | { label: string; href: string; links?: never }
  | { label: string; links: readonly NavigationMenuLink[]; href?: never }

type RootProps = ComponentProps<typeof Base.Root>

export interface NavigationMenuProps
  extends Omit<RootProps, 'className' | 'children' | 'value' | 'defaultValue' | 'onValueChange'> {
  className?: string | undefined
  items: readonly NavigationMenuEntry[]
  /** `href` of the page being shown. */
  current?: string | undefined
  renderLink?: RenderLink | undefined
  /** Names the navigation. */
  label?: string | undefined
  /** `label` of the open panel. */
  value?: string | null | undefined
  defaultValue?: string | null | undefined
  onValueChange?:
    | ((value: string | null, details: Base.Root.ChangeEventDetails) => void)
    | undefined
}

const WIRE = { taper: false, swell: 0.4, glow: 0 } as const

export function NavigationMenu({
  items,
  current,
  renderLink = plainLink,
  label = 'Main',
  value,
  defaultValue = null,
  onValueChange,
  orientation = 'horizontal',
  className,
  ...rest
}: NavigationMenuProps) {
  const { portal } = useLook()
  const [kept, setKept] = useState(defaultValue)
  const open = value === undefined ? kept : value

  const link = (item: NavigationMenuLink, className: string, children: ReactNode) => (
    <Base.Link
      className={className}
      href={item.href}
      active={item.href === current}
      closeOnClick
      render={(props) => renderLink({ ...props, href: item.href })}
    >
      {children}
    </Base.Link>
  )

  return (
    <Base.Root
      {...rest}
      aria-label={label}
      orientation={orientation}
      className={className ? `ww-nav ${className}` : 'ww-nav'}
      value={open}
      onValueChange={(next: string | null, details) => {
        onValueChange?.(next, details)
        if (!details.isCanceled) setKept(next)
      }}
    >
      <Base.List className="ww-nav-list">
        {items.map((entry) => {
          if (!entry.links) {
            return (
              <Base.Item key={entry.label}>
                {link(
                  entry,
                  'ww-nav-top',
                  <>
                    {entry.label}
                    <Wire
                      className="ww-nav-wire"
                      signal={entry.href === current ? 'done' : 'idle'}
                      options={WIRE}
                    />
                  </>,
                )}
              </Base.Item>
            )
          }
          const holds = entry.links.some((item) => item.href === current)
          return (
            <Base.Item key={entry.label} value={entry.label}>
              <Base.Trigger className="ww-nav-top" aria-current={holds ? 'true' : undefined}>
                {entry.label}
                <Base.Icon className="ww-nav-icon">
                  <Icon name="down" />
                </Base.Icon>
                <Wire
                  className="ww-nav-wire"
                  signal={holds || open === entry.label ? 'done' : 'idle'}
                  options={WIRE}
                />
              </Base.Trigger>
              <Base.Content className="ww-nav-content">
                <ul>
                  {entry.links.map((item) => (
                    <li key={item.href}>
                      {link(
                        item,
                        'ww-nav-card',
                        <>
                          <span className="ww-nav-card-title">{item.label}</span>
                          {item.description ? (
                            <span className="ww-nav-card-text">{item.description}</span>
                          ) : null}
                        </>,
                      )}
                    </li>
                  ))}
                </ul>
              </Base.Content>
            </Base.Item>
          )
        })}
      </Base.List>
      <Base.Portal container={portal}>
        <Base.Positioner
          className="ww-nav-positioner"
          sideOffset={8}
          collisionPadding={8}
          collisionAvoidance={{ side: 'none' }}
        >
          <Base.Popup className="ww-nav-popup">
            <Base.Viewport className="ww-nav-viewport" />
          </Base.Popup>
        </Base.Positioner>
      </Base.Portal>
    </Base.Root>
  )
}
