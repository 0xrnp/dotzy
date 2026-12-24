import type { ReactNode } from 'react'
import { HoverCard } from '../hover-card'
import { NumberedList, numberedContext, useMarkOf, useNumbered } from '../side-note/numbered'
import '../side-note/numbered.css'
import './reference.css'

export interface Source {
  id: string
  title: string
  authors: string | readonly string[]
  year: number | string
  url?: string | undefined
  venue?: string | undefined
  note?: string | undefined
}

const Context = numberedContext<Source>()

const names = (authors: Source['authors']) =>
  typeof authors === 'string' ? authors : authors.join(', ')

function Entry({ source }: { source: Source }) {
  return (
    <>
      <span className="ww-source-authors">{names(source.authors)}</span> ({source.year}).{' '}
      <cite>{source.url ? <a href={source.url}>{source.title}</a> : source.title}</cite>.
      {source.venue ? ` ${source.venue}.` : null}
      {source.note ? <span className="ww-source-note">{source.note}</span> : null}
    </>
  )
}

export interface ReferencesProps {
  /** Numbered in this order. */
  sources: readonly Source[]
  /** The text that holds the `Cite` marks. The list follows it. */
  children?: ReactNode
  label?: string | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  backLabel?: ((number: number, place: number) => string) | undefined
  className?: string | undefined
}

export function References({
  sources,
  children,
  label = 'References',
  headingLevel = 2,
  backLabel = (number, place) => `Back to the text, reference ${number}, place ${place}`,
  className,
}: ReferencesProps) {
  const list = useNumbered(sources)
  return (
    <Context value={list}>
      {children}
      <NumberedList
        list={list}
        className={
          className ? `ww-notes-list ww-source-list ${className}` : 'ww-notes-list ww-source-list'
        }
        heading={label}
        headingLevel={headingLevel}
        backLabel={backLabel}
        render={(source) => <Entry source={source} />}
      />
    </Context>
  )
}

export interface CiteProps {
  /** The id of a source in the `References` around it. */
  id: string
  label?: ((number: number, title: string) => string) | undefined
  missingLabel?: string | undefined
}

export function Cite({
  id,
  label = (number, title) => `Reference ${number}: ${title}`,
  missingLabel = 'missing reference',
}: CiteProps) {
  const mark = useMarkOf(Context, id)
  if (!mark)
    return (
      <span className="ww-mark ww-mark-missing">
        [{missingLabel}: {id}]
      </span>
    )
  const { item, number, anchor, target } = mark
  return (
    <span className="ww-mark">
      <HoverCard
        trigger={
          <a id={anchor} href={`#${target}`} aria-label={label(number, item.title)}>
            [{number}]
          </a>
        }
      >
        <p className="ww-source-preview">{item.title}</p>
        <p className="ww-source-preview-by">
          {names(item.authors)} ({item.year}){item.venue ? `. ${item.venue}` : null}
        </p>
      </HoverCard>
    </span>
  )
}
