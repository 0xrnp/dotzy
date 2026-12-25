import {
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Icon } from '../look/icon'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import './site-frame.css'

export interface SiteLink {
  label: string
  href: string
}

export interface SiteHeaderProps
  extends Omit<ComponentPropsWithoutRef<'header'>, 'children' | 'className'> {
  className?: string | undefined
  /** Links to the first page. */
  name?: ReactNode
  /** Where the name goes. */
  homeHref?: string | undefined
  /** The pages of the site. */
  links?: readonly SiteLink[] | undefined
  /** `href` of the page being shown. */
  current?: string | undefined
  /** Usually `SiteSearch`. It stays in view on a small screen. */
  search?: ReactNode
  /** Usually `ThemePicker`. On a small screen it is in the menu. */
  theme?: ReactNode
  /** The id of the element that holds the page's own content, for the first link on the page. */
  contentId?: string | undefined
  renderLink?: RenderLink | undefined
  skipLabel?: string | undefined
  /** Names the links. */
  linksLabel?: string | undefined
  menuLabel?: string | undefined
}

/** Takes the keyboard along. Browsers scroll to a target, but not all of them start from it. */
function skipTo(event: MouseEvent, id: string) {
  const content = document.getElementById(id)
  if (!content) return
  event.preventDefault()
  if (!content.hasAttribute('tabindex')) {
    content.tabIndex = -1
    // It is a place to read on from, not a control, so a ring around the whole page says nothing.
    content.style.outline = 'none'
  }
  content.focus()
}

export function SiteHeader({
  className,
  name,
  homeHref = '/',
  links = [],
  current,
  search,
  theme,
  contentId = 'content',
  renderLink = plainLink,
  skipLabel = 'Skip to content',
  linksLabel = 'Main',
  menuLabel = 'Menu',
  ...rest
}: SiteHeaderProps) {
  const live = useLive()
  const id = useId()
  const [open, setOpen] = useState(false)
  const header = useRef<HTMLElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const close = ({ key, target }: KeyboardEvent) => {
      // A popup opened from the menu is elsewhere in the page, and closes by itself first.
      if (key !== 'Escape' || !(target instanceof Node && header.current?.contains(target))) return
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('keydown', close)
    return () => document.removeEventListener('keydown', close)
  }, [open])

  return (
    <header
      {...rest}
      ref={header}
      className={className ? `dz-site-header ${className}` : 'dz-site-header'}
      data-live={live || undefined}
      data-open={open || undefined}
    >
      <a
        className="dz-site-skip"
        href={`#${contentId}`}
        onClick={(event) => skipTo(event, contentId)}
      >
        {skipLabel}
      </a>
      <div className="dz-site-bar">
        {name
          ? renderLink({
              href: homeHref,
              className: 'dz-site-name',
              'aria-current': current === homeHref ? 'page' : undefined,
              children: name,
            })
          : null}
        {links.length > 0 || theme ? (
          <>
            {/* Without scripts it could not open anything, and the links are simply there. */}
            {live ? (
              <button
                ref={button}
                type="button"
                className="dz-site-menu"
                aria-expanded={open}
                aria-controls={id}
                onClick={() => setOpen(!open)}
              >
                {menuLabel}
                <Icon name={open ? 'minus' : 'plus'} />
              </button>
            ) : null}
            <div id={id} className="dz-site-panel">
              {links.length > 0 ? (
                <nav aria-label={linksLabel}>
                  <ul className="dz-site-links">
                    {links.map(({ href, label }) => (
                      <li key={href}>
                        {renderLink({
                          href,
                          className: 'dz-site-link',
                          'aria-current': href === current ? 'page' : undefined,
                          onClick: () => setOpen(false),
                          children: (
                            <>
                              {label}
                              {href === current ? (
                                <Wire className="dz-site-wire" signal="lit" />
                              ) : null}
                            </>
                          ),
                        })}
                      </li>
                    ))}
                  </ul>
                </nav>
              ) : null}
              {theme ? <div className="dz-site-theme">{theme}</div> : null}
            </div>
          </>
        ) : null}
        {search ? <div className="dz-site-search">{search}</div> : null}
      </div>
    </header>
  )
}
