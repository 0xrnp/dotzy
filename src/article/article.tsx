import { type ComponentPropsWithoutRef, type ReactNode, useId } from 'react'
import { Prose } from '../prose'
import { Contents, type Heading } from './contents'
import './article.css'

export interface ArticleProps
  extends Omit<ComponentPropsWithoutRef<'article'>, 'children' | 'className' | 'title'> {
  className?: string | undefined
  title: ReactNode
  summary?: ReactNode
  /** When it was first written, such as `2026-11-02`. */
  date?: string | undefined
  updated?: string | undefined
  /** In minutes. */
  readingTime?: number | undefined
  tags?: readonly string[] | undefined
  children?: ReactNode
  /** Lists the headings beside the text. */
  contents?: boolean | undefined
  /** For `contents` without scripts. See `Contents`. */
  headings?: readonly Heading[] | undefined
  headingLevel?: 1 | 2 | 3 | undefined
  contentsLabel?: string | undefined
  updatedLabel?: string | undefined
  readingTimeLabel?: ((minutes: number) => string) | undefined
  tagsLabel?: string | undefined
  formatDate?: ((date: string) => string) | undefined
}

/** The same on every machine, so server and browser agree. */
function defaultDate(date: string) {
  const at = new Date(date)
  if (Number.isNaN(at.getTime())) return date
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(at)
}

export function Article({
  className,
  title,
  summary,
  date,
  updated,
  readingTime,
  tags = [],
  children,
  contents = false,
  headings,
  headingLevel = 1,
  contentsLabel,
  updatedLabel = 'Updated',
  readingTimeLabel = (minutes) => `${minutes} min read`,
  tagsLabel = 'Tags',
  formatDate = defaultDate,
  ...rest
}: ArticleProps) {
  const contentId = useId()
  const Title = `h${headingLevel}` as const
  return (
    <article
      {...rest}
      className={className ? `dw-article ${className}` : 'dw-article'}
      data-contents={contents || undefined}
    >
      <div className="dw-article-grid">
        <header className="dw-article-head">
          <Title className="dw-article-title">{title}</Title>
          {summary ? <p className="dw-article-summary">{summary}</p> : null}
          {date || updated || readingTime !== undefined ? (
            <p className="dw-article-meta">
              {date ? <time dateTime={date}>{formatDate(date)}</time> : null}
              {updated ? (
                <span>
                  {updatedLabel} <time dateTime={updated}>{formatDate(updated)}</time>
                </span>
              ) : null}
              {readingTime === undefined ? null : <span>{readingTimeLabel(readingTime)}</span>}
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul className="dw-article-tags" aria-label={tagsLabel}>
              {tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          ) : null}
        </header>
        {contents ? (
          <div className="dw-article-contents">
            <Contents contentId={contentId} headings={headings} label={contentsLabel} />
          </div>
        ) : null}
        <Prose id={contentId} className="dw-article-body">
          {children}
        </Prose>
      </div>
    </article>
  )
}
