import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { Avatar } from '../avatar'
import './quotes.css'

export interface QuotedPerson {
  quote: ReactNode
  name: string
  /** What they do. */
  role?: string | undefined
  /** Address of a small picture. Their initials show without it. */
  picture?: string | undefined
  /** Address of the place where they said it. */
  href?: string | undefined
  /** That place in words, such as "a talk in Porto". */
  where?: string | undefined
}

export interface QuotesProps
  extends Omit<ComponentPropsWithoutRef<'ul'>, 'children' | 'className'> {
  className?: string | undefined
  /** What people said, and who they are. */
  quotes: readonly QuotedPerson[]
  /** The link of a quote that has an address and no `where`. */
  whereLabel?: string | undefined
  emptyText?: ReactNode
}

/** What people said, each with who it was. In as many columns as there is room for. */
export function Quotes({
  className,
  quotes,
  whereLabel = 'Where it was said',
  emptyText = 'Nobody has said anything yet',
  ...rest
}: QuotesProps) {
  if (quotes.length === 0) return <p className="dw-quotes-empty">{emptyText}</p>
  return (
    <ul {...rest} className={className ? `dw-quotes ${className}` : 'dw-quotes'}>
      {quotes.map(({ quote, name, role, picture, href, where = whereLabel }, i) => (
        <li key={typeof quote === 'string' ? quote : `${name} ${i}`}>
          <figure className="dw-quotes-one">
            <blockquote cite={href}>{quote}</blockquote>
            <figcaption>
              {/* The name is beside it. */}
              <span aria-hidden="true">
                <Avatar name={name} src={picture} />
              </span>
              <span className="dw-quotes-person">
                <span className="dw-quotes-name">{name}</span>
                {role ? <span>{role}</span> : null}
                {href ? (
                  <a href={href}>
                    {where}
                    <span className="dw-hidden"> ({name})</span>
                  </a>
                ) : null}
              </span>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  )
}
