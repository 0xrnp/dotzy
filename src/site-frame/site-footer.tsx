import type { ComponentPropsWithoutRef } from 'react'
import { plainLink, type RenderLink } from '../link/link'
import type { SiteLink } from './site-header'
import './site-frame.css'

export interface SiteFooterProps extends Omit<ComponentPropsWithoutRef<'footer'>, 'className'> {
  className?: string | undefined
  /** Pages and places elsewhere. */
  links?: readonly SiteLink[] | undefined
  renderLink?: RenderLink | undefined
  /** Names the links. */
  linksLabel?: string | undefined
}

/** Its children come before the links: a few words, an address, a date. */
export function SiteFooter({
  className,
  children,
  links = [],
  renderLink = plainLink,
  linksLabel = 'More',
  ...rest
}: SiteFooterProps) {
  return (
    <footer {...rest} className={className ? `dw-site-footer ${className}` : 'dw-site-footer'}>
      <div className="dw-site-words">{children}</div>
      {links.length > 0 ? (
        <nav aria-label={linksLabel}>
          <ul className="dw-site-links">
            {links.map(({ href, label }) => (
              <li key={href}>{renderLink({ href, className: 'dw-site-link', children: label })}</li>
            ))}
          </ul>
        </nav>
      ) : null}
    </footer>
  )
}
