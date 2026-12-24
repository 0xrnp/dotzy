import { Menu as Base } from '@base-ui/react/menu'
import {
  type ComponentPropsWithoutRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import '../menu/menu.css'
import './breadcrumb.css'

export interface BreadcrumbItem {
  label: string
  href: string
}

export interface BreadcrumbProps extends Omit<ComponentPropsWithoutRef<'nav'>, 'children'> {
  /** From the root to the current page, which is the last one. */
  items: readonly BreadcrumbItem[]
  renderLink?: RenderLink | undefined
  label?: string | undefined
  /** Names the button that holds the folded pages. */
  moreLabel?: string | undefined
}

const JOIN = { strands: 1, taper: false, swell: 0, glow: 0, sparks: 0 } as const

function Join() {
  return (
    <span className="dw-breadcrumb-join" aria-hidden="true">
      <Wire signal="lit" options={JOIN} />
    </span>
  )
}

/** How many pages after the first must fold for the path to fit. */
function useFolded() {
  const nav = useRef<HTMLElement>(null)
  const ruler = useRef<HTMLOListElement>(null)
  const [folded, setFolded] = useState(0)

  const measure = useCallback(() => {
    const box = nav.current
    const row = ruler.current
    if (!box || !row) return
    const widths = Array.from(row.children, (li) => (li as HTMLElement).offsetWidth)
    // The last width is the button's.
    const more = widths.pop() ?? 0
    let total = widths.reduce((sum, width) => sum + width, 0)
    let count = 0
    while (box.clientWidth > 0 && total > box.clientWidth && count < widths.length - 2) {
      total -= widths[count + 1] ?? 0
      if (count === 0) total += more
      count += 1
    }
    setFolded(count)
  }, [])

  // Every render, because the items may have changed. The observer covers width and fonts.
  useLayoutEffect(measure)
  useEffect(() => {
    const observer = new ResizeObserver(measure)
    if (nav.current) observer.observe(nav.current)
    if (ruler.current) observer.observe(ruler.current)
    return () => observer.disconnect()
  }, [measure])

  return { nav, ruler, folded }
}

export function Breadcrumb({
  items,
  renderLink = plainLink,
  label = 'Breadcrumb',
  moreLabel = 'Show more pages',
  className,
  ...rest
}: BreadcrumbProps) {
  const { portal } = useDotwork()
  const { nav, ruler, folded } = useFolded()
  const hidden = items.slice(1, 1 + folded)
  const shown = [...items.slice(0, 1), ...items.slice(1 + folded)]

  return (
    <nav
      {...rest}
      ref={nav}
      aria-label={label}
      className={className ? `dw-breadcrumb ${className}` : 'dw-breadcrumb'}
    >
      <ol className="dw-breadcrumb-list">
        {shown.map((item, i) => {
          const current = item === items.at(-1)
          return [
            i === 1 && hidden.length > 0 ? (
              <li key="more" className="dw-breadcrumb-more">
                <Join />
                <Base.Root>
                  <Base.Trigger className="dw-breadcrumb-button" aria-label={moreLabel}>
                    <Icon name="more" />
                  </Base.Trigger>
                  <Base.Portal container={portal}>
                    <Base.Positioner
                      className="dw-menu-positioner"
                      align="start"
                      sideOffset={6}
                      collisionPadding={8}
                    >
                      <Base.Popup className="dw-menu">
                        {hidden.map((page) => (
                          <Base.LinkItem
                            key={page.href}
                            className="dw-menu-item dw-breadcrumb-option"
                            label={page.label}
                            href={page.href}
                            closeOnClick
                            render={(props) => renderLink({ ...props, href: page.href })}
                          >
                            {page.label}
                          </Base.LinkItem>
                        ))}
                      </Base.Popup>
                    </Base.Positioner>
                  </Base.Portal>
                </Base.Root>
              </li>
            ) : null,
            <li key={item.href}>
              {i > 0 ? <Join /> : null}
              {renderLink({
                href: item.href,
                className: 'dw-breadcrumb-link',
                title: item.label,
                'aria-current': current ? 'page' : undefined,
                children: item.label,
              })}
            </li>,
          ]
        })}
      </ol>
      {/* Every part at its full width, never seen, to work out what fits. */}
      <div className="dw-breadcrumb-ruler" aria-hidden="true">
        <ol className="dw-breadcrumb-list" ref={ruler}>
          {items.map((item, i) => (
            <li key={item.href}>
              {i > 0 ? <span className="dw-breadcrumb-join" /> : null}
              <span
                className="dw-breadcrumb-link"
                data-current={i === items.length - 1 || undefined}
              >
                {item.label}
              </span>
            </li>
          ))}
          <li>
            <span className="dw-breadcrumb-join" />
            <span className="dw-breadcrumb-button">
              <Icon name="more" />
            </span>
          </li>
        </ol>
      </div>
    </nav>
  )
}
