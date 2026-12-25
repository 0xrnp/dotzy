import { Dialog as Base } from '@base-ui/react/dialog'
import {
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import { Tooltip } from '../tooltip'
import { Wire } from '../wire'
import { type SidebarHandle, useNarrow } from './handle'
import './sidebar.css'

export interface SidebarSubItem {
  label: string
  href: string
  badge?: ReactNode
}

export interface SidebarItem extends SidebarSubItem {
  /** Without one, the first letter stands in when the sidebar is collapsed. */
  icon?: ReactNode
  /** One level of pages under this one. They are hidden while collapsed. */
  children?: readonly SidebarSubItem[] | undefined
}

export interface SidebarGroup {
  label?: string | undefined
  items: readonly SidebarItem[]
}

export interface SidebarProps extends Omit<ComponentPropsWithoutRef<'nav'>, 'children'> {
  items: readonly SidebarGroup[]
  /** `href` of the page being shown. */
  current?: string | undefined
  renderLink?: RenderLink | undefined
  /** Above the list, for a name or a logo. */
  header?: ReactNode
  /** Narrow, with only the icons, when the page keeps it. */
  collapsed?: boolean | undefined
  defaultCollapsed?: boolean | undefined
  /** Keep the value if it should be remembered. */
  onCollapsedChange?: ((collapsed: boolean) => void) | undefined
  /** With a handle and a `SidebarTrigger`, narrow screens get a drawer. */
  handle?: SidebarHandle | undefined
  open?: boolean | undefined
  onOpenChange?: Base.Root.Props['onOpenChange'] | undefined
  label?: string | undefined
  collapseLabel?: string | undefined
  expandLabel?: string | undefined
  closeLabel?: string | undefined
}

const RAIL = { taper: false, swell: 0.4, glow: 0, every: 90 } as const
const MARK = { taper: false, swell: 0.2, glow: 0, weight: 2.4 } as const

/** Where the lit part of the wire goes, measured from the current link. */
function useMark() {
  const list = useRef<HTMLDivElement>(null)
  const [mark, setMark] = useState<{ top: number; height: number }>()

  const measure = useCallback(() => {
    const box = list.current
    const link = box?.querySelector('[aria-current]')
    if (!box || !link) return setMark(undefined)
    const top = link.getBoundingClientRect().top - box.getBoundingClientRect().top
    const height = link.getBoundingClientRect().height
    setMark((old) => (old?.top === top && old.height === height ? old : { top, height }))
  }, [])

  useLayoutEffect(measure)
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    if (list.current) observer.observe(list.current)
    return () => observer.disconnect()
  }, [measure])

  return { list, mark }
}

interface PanelProps {
  items: readonly SidebarGroup[]
  current: string | undefined
  renderLink: RenderLink
  collapsed: boolean
  /** Called after a link is followed in this tab. */
  onFollow?: (() => void) | undefined
}

function Panel({ items, current, renderLink, collapsed, onFollow }: PanelProps) {
  const { list, mark } = useMark()
  // One icon anywhere gives every top row the room for one, so the names line up.
  const icons = items.some((group) => group.items.some((item) => item.icon))

  const link = (item: SidebarItem, top: boolean, within = false) => {
    const element = renderLink({
      href: item.href,
      className: 'dw-sidebar-link',
      'aria-current': item.href === current ? 'page' : within ? 'true' : undefined,
      onClick: (event: MouseEvent) => {
        if (!(event.metaKey || event.ctrlKey || event.shiftKey)) onFollow?.()
      },
      children: (
        <>
          {item.icon || collapsed || (icons && top) ? (
            <span className="dw-sidebar-icon" aria-hidden="true">
              {item.icon ?? (collapsed ? item.label.slice(0, 1) : null)}
            </span>
          ) : null}
          <span className={collapsed ? 'dw-hidden' : 'dw-sidebar-label'}>{item.label}</span>
          {item.badge !== undefined && item.badge !== null ? (
            <>
              <span className="dw-hidden">, </span>
              <span className="dw-sidebar-badge">{item.badge}</span>
            </>
          ) : null}
        </>
      ),
    })
    return collapsed ? (
      <Tooltip content={item.label} side="right" delay={100}>
        {element}
      </Tooltip>
    ) : (
      element
    )
  }

  return (
    <div className="dw-sidebar-list" ref={list}>
      <span className="dw-sidebar-rail" aria-hidden="true">
        <Wire signal="idle" options={RAIL} />
      </span>
      {mark ? (
        <span
          className="dw-sidebar-rail dw-sidebar-mark"
          aria-hidden="true"
          style={{ translate: `0 ${mark.top}px`, height: mark.height }}
        >
          <Wire signal="lit" options={MARK} />
        </span>
      ) : null}
      {items.map((group) => (
        <div key={group.label ?? group.items[0]?.href} className="dw-sidebar-group">
          {group.label ? (
            <span className={collapsed ? 'dw-hidden' : 'dw-sidebar-heading'}>{group.label}</span>
          ) : null}
          <ul aria-label={group.label}>
            {group.items.map((item) => (
              <li key={item.href}>
                {link(
                  item,
                  true,
                  collapsed && item.children?.some((child) => child.href === current),
                )}
                {item.children && !collapsed ? (
                  <ul className="dw-sidebar-children" data-icons={icons || undefined}>
                    {item.children.map((child) => (
                      <li key={child.href}>{link(child, false)}</li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  )
}

export function Sidebar({
  items,
  current,
  renderLink = plainLink,
  header,
  collapsed,
  defaultCollapsed = false,
  onCollapsedChange,
  handle,
  open,
  onOpenChange,
  label = 'Main',
  collapseLabel = 'Collapse sidebar',
  expandLabel = 'Expand sidebar',
  closeLabel = 'Close menu',
  className,
  ...rest
}: SidebarProps) {
  const { portal } = useDotwork()
  const narrow = useNarrow(handle?.query)
  const [kept, setKept] = useState(defaultCollapsed)
  const small = collapsed ?? kept
  const panel = { items, current, renderLink }

  if (handle && narrow) {
    return (
      <Base.Root handle={handle.dialog} open={open} onOpenChange={onOpenChange}>
        <Base.Portal container={portal}>
          <Base.Backdrop className="dw-sidebar-backdrop" />
          <Base.Popup className="dw-sidebar-drawer">
            <Base.Title className="dw-hidden">{label}</Base.Title>
            <Base.Close className="dw-sidebar-button dw-sidebar-close" aria-label={closeLabel}>
              <Icon name="close" />
            </Base.Close>
            <nav
              {...rest}
              aria-label={label}
              className={className ? `dw-sidebar ${className}` : 'dw-sidebar'}
            >
              {header}
              <Panel {...panel} collapsed={false} onFollow={() => handle.dialog.close()} />
            </nav>
          </Base.Popup>
        </Base.Portal>
      </Base.Root>
    )
  }

  const toggle = small ? expandLabel : collapseLabel
  return (
    <nav
      {...rest}
      aria-label={label}
      data-collapsed={small || undefined}
      className={className ? `dw-sidebar ${className}` : 'dw-sidebar'}
    >
      {header && !small ? header : null}
      <Panel {...panel} collapsed={small} />
      <button
        type="button"
        className="dw-sidebar-button"
        aria-label={toggle}
        aria-expanded={!small}
        onClick={() => {
          setKept(!small)
          onCollapsedChange?.(!small)
        }}
      >
        <Icon name={small ? 'unfold' : 'fold'} />
      </button>
    </nav>
  )
}
