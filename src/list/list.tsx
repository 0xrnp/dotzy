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
      className={className ? `dw-list ${className}` : 'dw-list'}
      data-dividers={dividers || undefined}
    >
      {items.length === 0 ? <li className="dw-list-empty">{emptyText}</li> : null}
      {items.map(({ id, title, description, leading, trailing, href, onPress }) => (
        <li key={id} className="dw-list-row">
          {leading ? <div className="dw-list-leading">{leading}</div> : null}
          <div className="dw-list-text">
            {href !== undefined ? (
              renderLink({ href, className: 'dw-list-title dw-list-press', children: title })
            ) : onPress ? (
              <button type="button" className="dw-list-title dw-list-press" onClick={onPress}>
                {title}
              </button>
            ) : (
              <div className="dw-list-title">{title}</div>
            )}
            {description ? <div className="dw-list-description">{description}</div> : null}
          </div>
          {trailing ? <div className="dw-list-trailing">{trailing}</div> : null}
        </li>
      ))}
    </ul>
  )
}
