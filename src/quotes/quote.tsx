import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import './quotes.css'

export interface QuoteProps
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children' | 'className'> {
  className?: string | undefined
  /** What was said. */
  children?: ReactNode
  /** Who said it, or where it is written. */
  source?: ReactNode
  /** Address of the source. */
  href?: string | undefined
}

/** Words of someone else, set apart from the text around them. */
export function Quote({ className, children, source, href, ...rest }: QuoteProps) {
  const name = source ?? href
  return (
    <figure {...rest} className={className ? `dz-quote ${className}` : 'dz-quote'}>
      <blockquote cite={href}>{children}</blockquote>
      {name ? <figcaption>{href ? <a href={href}>{name}</a> : name}</figcaption> : null}
    </figure>
  )
}
