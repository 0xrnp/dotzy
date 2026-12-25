import { type ComponentPropsWithoutRef, useId, useState } from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { List } from '../list'
import { Icon } from '../look/icon'
import type { Post } from '../post-list'
import { Wire } from '../wire'
import './post-nav.css'

/** A whole `Post` fits as well. */
export type PostLink = Pick<Post, 'title' | 'href' | 'readingTime'>

export interface PostNavProps
  extends Omit<ComponentPropsWithoutRef<'nav'>, 'children' | 'className'> {
  className?: string | undefined
  /** The one written before this one. */
  previous?: PostLink | undefined
  /** The one written after this one. */
  next?: PostLink | undefined
  /** Others that a reader may want. */
  related?: readonly PostLink[] | undefined
  renderLink?: RenderLink | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  /** Names it for assistive technology. */
  label?: string | undefined
  previousLabel?: string | undefined
  nextLabel?: string | undefined
  relatedLabel?: string | undefined
  readingTimeLabel?: ((minutes: number) => string) | undefined
}

type Way = 'previous' | 'next'
const WIRE = { taper: false, swell: 0.4, glow: 5 } as const

/** For the end of an article. */
export function PostNav({
  className,
  previous,
  next,
  related = [],
  renderLink = plainLink,
  headingLevel = 2,
  label = 'More posts',
  previousLabel = 'Previous',
  nextLabel = 'Next',
  relatedLabel = 'Related',
  readingTimeLabel = (minutes) => `${minutes} min`,
  ...rest
}: PostNavProps) {
  const id = useId()
  /** The one pointed at. Its wire runs to where it leads. */
  const [near, setNear] = useState<Way>()
  const RelatedHeading = `h${headingLevel}` as const
  if (!previous && !next && related.length === 0) return null

  const way = (to: Way, name: string, { href, title }: PostLink) => {
    const leave = () => setNear((now) => (now === to ? undefined : now))
    return renderLink({
      href,
      rel: to === 'next' ? 'next' : 'prev',
      className: `dz-post-nav-way dz-post-nav-${to}`,
      onPointerEnter: () => setNear(to),
      onPointerLeave: leave,
      onFocus: () => setNear(to),
      onBlur: leave,
      children: (
        <>
          <span className="dz-post-nav-name">
            <Icon name={to === 'next' ? 'arrow-right' : 'arrow-left'} />
            {name}
          </span>{' '}
          <span className="dz-post-nav-title">{title}</span>
          <Wire className="dz-post-nav-wire" signal={near === to ? 'lit' : 'idle'} options={WIRE} />
        </>
      ),
    })
  }

  return (
    <nav
      {...rest}
      aria-label={label}
      className={className ? `dz-post-nav ${className}` : 'dz-post-nav'}
    >
      {previous || next ? (
        <div className="dz-post-nav-ways">
          {previous ? way('previous', previousLabel, previous) : null}
          {next ? way('next', nextLabel, next) : null}
        </div>
      ) : null}
      {related.length > 0 ? (
        <div>
          <RelatedHeading id={id} className="dz-post-nav-related">
            {relatedLabel}
          </RelatedHeading>
          <List
            aria-labelledby={id}
            renderLink={renderLink}
            items={related.map(({ title, href, readingTime }) => ({
              id: href,
              title,
              href,
              trailing:
                readingTime === undefined ? undefined : (
                  <span className="dz-post-nav-time">{readingTimeLabel(readingTime)}</span>
                ),
            }))}
          />
        </div>
      ) : null}
    </nav>
  )
}
