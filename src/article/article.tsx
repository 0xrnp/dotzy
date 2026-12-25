import { type ComponentPropsWithoutRef, type ReactNode, useId } from 'react'
import { useDotzy } from '../look/provider'
import { Prose } from '../prose'
import { Contents, type ContentsHeading } from './contents'
import './article.css'

export interface ArticleProps
  extends Omit<ComponentPropsWithoutRef<'article'>, 'children' | 'className' | 'title'> {
  className?: string | undefined
  title: ReactNode
  /** One or two sentences under the title. */
  summary?: ReactNode
  /** When it was first written, such as `2026-11-02`. */
  date?: string | undefined
  /** ISO date of the last change. */
  updated?: string | undefined
  /** In minutes. */
  readingTime?: number | undefined
  /** What it is about. */
  tags?: readonly string[] | undefined
  children?: ReactNode
  /** Lists the headings beside the text. */
  contents?: boolean | undefined
  /** For `contents` without scripts. See `Contents`. */
  headings?: readonly ContentsHeading[] | undefined
  headingLevel?: 1 | 2 | 3 | undefined
  contentsLabel?: string | undefined
  updatedLabel?: string | undefined
  readingTimeLabel?: ((minutes: number) => string) | undefined
  tagsLabel?: string | undefined
  /** Writes the dates in another way. */
  formatDate?: ((date: string) => string) | undefined
}

/** In the language of the page and not of the visitor, because the text is in it as well. */
function dateIn(locale: string, date: string) {
  const at = new Date(date)
  if (Number.isNaN(at.getTime())) return date
  return new Intl.DateTimeFormat(locale, {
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
  formatDate,
  ...rest
}: ArticleProps) {
  const { locale = 'en-GB' } = useDotzy()
  const write = formatDate ?? ((at: string) => dateIn(locale, at))
  const contentId = useId()
  const Title = `h${headingLevel}` as const
  return (
    <article
      {...rest}
      className={className ? `dz-article ${className}` : 'dz-article'}
      data-contents={contents || undefined}
    >
      <div className="dz-article-grid">
        <header className="dz-article-head">
          <Title className="dz-article-title">{title}</Title>
          {summary ? <p className="dz-article-summary">{summary}</p> : null}
          {date || updated || readingTime !== undefined ? (
            <p className="dz-article-meta">
              {date ? (
                <time dateTime={date} suppressHydrationWarning>
                  {write(date)}
                </time>
              ) : null}
              {updated ? (
                <span>
                  {updatedLabel}{' '}
                  <time dateTime={updated} suppressHydrationWarning>
                    {write(updated)}
                  </time>
                </span>
              ) : null}
              {readingTime === undefined ? null : <span>{readingTimeLabel(readingTime)}</span>}
            </p>
          ) : null}
          {tags.length > 0 ? (
            <ul className="dz-article-tags" aria-label={tagsLabel}>
              {tags.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          ) : null}
        </header>
        {contents ? (
          <div className="dz-article-contents">
            <Contents contentId={contentId} headings={headings} label={contentsLabel} />
          </div>
        ) : null}
        <Prose id={contentId} className="dz-article-body">
          {children}
        </Prose>
      </div>
    </article>
  )
}
