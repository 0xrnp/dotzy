import { type ComponentPropsWithoutRef, type ReactNode, useId, useState } from 'react'
import { Button } from '../button'
import { Field } from '../field'
import { plainLink, type RenderLink } from '../link/link'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
import { countTags, TagFilter } from '../project/tag-filter'
import './post-list.css'

export interface Post {
  title: string
  href: string
  /** A day, such as `2026-11-02`. */
  date: string
  summary?: string | undefined
  tags?: readonly string[] | undefined
  /** In minutes. */
  readingTime?: number | undefined
  /** `of` is how many parts there will be, when you know. */
  series?: { name: string; part: number; of?: number | undefined } | undefined
}

export interface PostListProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** In any order. The newest comes first. */
  posts: readonly Post[]
  /** Leave it out for a short list. */
  searchable?: boolean | undefined
  /** The tag shown. `null` is everything. */
  tag?: string | null | undefined
  defaultTag?: string | null | undefined
  onTagChange?: ((tag: string | null) => void) | undefined
  renderLink?: RenderLink | undefined
  /** Level of the years. The titles are one deeper. */
  headingLevel?: 2 | 3 | 4 | undefined
  searchLabel?: string | undefined
  tagsLabel?: string | undefined
  allLabel?: string | undefined
  readingTimeLabel?: ((minutes: number) => string) | undefined
  seriesLabel?: ((series: NonNullable<Post['series']>) => string) | undefined
  /** The day beside a post. Its year is in the heading. */
  formatDate?: ((date: string) => string) | undefined
  /** Heading for posts whose date cannot be read. */
  undatedLabel?: string | undefined
  emptyText?: ReactNode
  noMatchText?: ReactNode
  clearLabel?: string | undefined
  /** Read out as the matches change. */
  countText?: ((count: number) => string) | undefined
}

const timeOf = (date: string) => new Date(date).getTime()
/** In the language of the page and not of the visitor, because the titles are in it as well. */
function dayIn(locale: string): (date: string) => string {
  const day = new Intl.DateTimeFormat(locale, { day: '2-digit', month: 'short', timeZone: 'UTC' })
  return (date) => (Number.isNaN(timeOf(date)) ? date : day.format(timeOf(date)))
}

// Only the Latin, Greek and Cyrillic accents. Marks in scripts such as Devanagari are letters.
const fold = (text: string) =>
  text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()

/** Every word must be somewhere in the post, in any order. */
export function findPosts(posts: readonly Post[], query: string, tag: string | null): Post[] {
  const words = fold(query).split(/\s+/).filter(Boolean)
  return posts.filter((post) => {
    if (tag && !post.tags?.includes(tag)) return false
    const text = fold(
      [post.title, post.summary, post.series?.name, ...(post.tags ?? [])].filter(Boolean).join(' '),
    )
    return words.every((word) => text.includes(word))
  })
}

/** Newest first. Posts without a readable date come last, under `null`. */
export function groupByYear(posts: readonly Post[]): { year: number | null; posts: Post[] }[] {
  const dated = posts.filter((post) => !Number.isNaN(timeOf(post.date)))
  const groups = new Map<number | null, Post[]>()
  for (const post of dated.sort((a, b) => timeOf(b.date) - timeOf(a.date))) {
    const year = new Date(post.date).getUTCFullYear()
    groups.set(year, [...(groups.get(year) ?? []), post])
  }
  const undated = posts.filter((post) => Number.isNaN(timeOf(post.date)))
  if (undated.length > 0) groups.set(null, undated)
  return [...groups].map(([year, posts]) => ({ year, posts }))
}

export function PostList({
  className,
  posts,
  searchable = false,
  tag,
  defaultTag = null,
  onTagChange,
  renderLink = plainLink,
  headingLevel = 3,
  searchLabel = 'Search posts',
  tagsLabel = 'Show posts about',
  allLabel = 'All',
  readingTimeLabel = (minutes) => `${minutes} min`,
  seriesLabel = ({ name, part, of }) => `${name}, part ${part}${of ? ` of ${of}` : ''}`,
  formatDate,
  undatedLabel = 'No date',
  emptyText = 'Nothing written yet',
  noMatchText = 'No post has all of that in it.',
  clearLabel = 'Show all posts',
  countText = (count) => (count === 1 ? '1 post' : `${count} posts`),
  ...rest
}: PostListProps) {
  const scripted = useLive()
  const { locale = 'en-GB' } = useDotwork()
  const write = formatDate ?? dayIn(locale)
  const id = useId()
  const [query, setQuery] = useState('')
  const [own, setOwn] = useState(defaultTag)
  const chosen = tag === undefined ? own : tag
  const choose = (next: string | null) => {
    setOwn(next)
    onTagChange?.(next)
  }
  const tags = countTags(posts)
  const found = findPosts(posts, query, chosen)
  const Year = `h${headingLevel}` as const
  const Title = headingLevel === 2 ? 'h3' : headingLevel === 3 ? 'h4' : 'h5'

  return (
    <div {...rest} className={className ? `dw-posts ${className}` : 'dw-posts'}>
      {/* Without scripts these would do nothing. The posts are plain links and stay. */}
      {scripted && posts.length > 0 && (searchable || tags.length > 1) ? (
        <div className="dw-posts-tools">
          {searchable ? (
            <Field type="search" label={searchLabel} value={query} onValueChange={setQuery} />
          ) : null}
          {tags.length > 1 ? (
            <TagFilter
              tags={tags}
              value={chosen}
              onValueChange={choose}
              label={tagsLabel}
              allLabel={allLabel}
            />
          ) : null}
        </div>
      ) : null}
      <span role="status" className="dw-hidden">
        {query.trim() || chosen ? countText(found.length) : null}
      </span>

      {groupByYear(found).map(({ year, posts }) => (
        <section key={year} className="dw-posts-year" aria-labelledby={`${id}-${year}`}>
          <Year id={`${id}-${year}`} className="dw-posts-heading">
            {year ?? undatedLabel}
          </Year>
          <ul>
            {posts.map((post) => (
              <li key={post.href} className="dw-post">
                <time
                  className="dw-post-date"
                  dateTime={year === null ? undefined : post.date}
                  suppressHydrationWarning
                >
                  {write(post.date)}
                </time>
                <div className="dw-post-text">
                  <Title className="dw-post-title">
                    {renderLink({
                      href: post.href,
                      className: 'dw-post-link',
                      children: post.title,
                    })}
                  </Title>
                  {post.summary ? <p className="dw-post-summary">{post.summary}</p> : null}
                  {post.series ? (
                    <p className="dw-post-series">{seriesLabel(post.series)}</p>
                  ) : null}
                </div>
                <p className="dw-post-about">
                  {post.tags?.map((one) => (
                    <span key={one}>{one}</span>
                  ))}
                  {post.readingTime === undefined ? null : (
                    <span className="dw-post-time">{readingTimeLabel(post.readingTime)}</span>
                  )}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
      {posts.length === 0 ? <p className="dw-posts-empty">{emptyText}</p> : null}
      {posts.length > 0 && found.length === 0 ? (
        <div className="dw-posts-empty">
          <p>{noMatchText}</p>
          <Button
            variant="quiet"
            onClick={() => {
              setQuery('')
              choose(null)
            }}
          >
            {clearLabel}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
