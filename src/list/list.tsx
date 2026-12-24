import type { ComponentPropsWithoutRef, ReactNode } from 'react'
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

export interface ListLinkProps {
  href: string
  className: string
  children: ReactNode
}

export interface ListProps extends Omit<ComponentPropsWithoutRef<'ul'>, 'children'> {
  items: readonly ListItem[]
  /** Use your router's link. */
  renderLink?: ((props: ListLinkProps) => ReactNode) | undefined
  emptyText?: ReactNode
  dividers?: boolean | undefined
}

export function List({
  items,
  renderLink = (props) => <a {...props} />,
  emptyText = 'Nothing here yet',
  dividers = true,
  className,
  ...rest
}: ListProps) {
  return (
    <ul
      {...rest}
      className={className ? `ww-list ${className}` : 'ww-list'}
      data-dividers={dividers || undefined}
    >
      {items.length === 0 ? <li className="ww-list-empty">{emptyText}</li> : null}
      {items.map(({ id, title, description, leading, trailing, href, onPress }) => (
        <li key={id} className="ww-list-row">
          {leading ? <div className="ww-list-leading">{leading}</div> : null}
          <div className="ww-list-text">
            {href !== undefined ? (
              renderLink({ href, className: 'ww-list-title ww-list-press', children: title })
            ) : onPress ? (
              <button type="button" className="ww-list-title ww-list-press" onClick={onPress}>
                {title}
              </button>
            ) : (
              <div className="ww-list-title">{title}</div>
            )}
            {description ? <div className="ww-list-description">{description}</div> : null}
          </div>
          {trailing ? <div className="ww-list-trailing">{trailing}</div> : null}
        </li>
      ))}
    </ul>
  )
}
