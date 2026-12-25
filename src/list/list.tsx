import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { plainLink, type RenderLink } from '../link/link'
import './list.css'

export type ListItem = {
  id: string
  title: ReactNode
  description?: ReactNode
  leading?: ReactNode
  /** Stays pressable on its own when the row is a link or a button. */
  trailing?: ReactNode
} & (
  | { href?: string | undefined; onPress?: never }
  | { href?: never; onPress?: (() => void) | undefined }
)

export interface ListProps extends Omit<ComponentPropsWithoutRef<'ul'>, 'children'> {
  items: readonly ListItem[]
  /** Use your router's link. */
  renderLink?: RenderLink | undefined
  emptyText?: ReactNode
  /** A thin line between items. */
  dividers?: boolean | undefined
}

export function List({
  items,
  renderLink = plainLink,
  emptyText = 'Nothing here yet',
  dividers = true,
  className,
  ...rest
}: ListProps) {
  return (
    <ul
      {...rest}
      className={className ? `dz-list ${className}` : 'dz-list'}
      data-dividers={dividers || undefined}
    >
      {items.length === 0 ? <li className="dz-list-empty">{emptyText}</li> : null}
      {items.map(({ id, title, description, leading, trailing, href, onPress }) => (
        <li key={id} className="dz-list-row">
          {leading ? <div className="dz-list-leading">{leading}</div> : null}
          <div className="dz-list-text">
            {href !== undefined ? (
              renderLink({ href, className: 'dz-list-title dz-list-press', children: title })
            ) : onPress ? (
              <button type="button" className="dz-list-title dz-list-press" onClick={onPress}>
                {title}
              </button>
            ) : (
              <div className="dz-list-title">{title}</div>
            )}
            {description ? <div className="dz-list-description">{description}</div> : null}
          </div>
          {trailing ? <div className="dz-list-trailing">{trailing}</div> : null}
        </li>
      ))}
    </ul>
  )
}
