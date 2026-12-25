import type { ComponentPropsWithoutRef, ReactNode } from 'react'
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
      <span className="dz-source-authors">{names(source.authors)}</span> ({source.year}).{' '}
      <cite>{source.url ? <a href={source.url}>{source.title}</a> : source.title}</cite>.
      {source.venue ? ` ${source.venue}.` : null}
      {source.note ? <span className="dz-source-note">{source.note}</span> : null}
    </>
  )
}

export interface ReferencesProps extends ComponentPropsWithoutRef<'section'> {
  /** Numbered in this order. */
  sources: readonly Source[]
  /** The text that holds the `Cite` marks. The list follows it. */
  children?: ReactNode
  label?: string | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  backLabel?: ((number: number, place: number) => string) | undefined
}

export function References({
  sources,
  children,
  label = 'References',
  headingLevel = 2,
  backLabel = (number, place) => `Back to the text, reference ${number}, place ${place}`,
  className,
  ...rest
}: ReferencesProps) {
  const list = useNumbered(sources)
  return (
    <Context value={list}>
      {children}
      <NumberedList
        {...rest}
        list={list}
        className={
          className ? `dz-notes-list dz-source-list ${className}` : 'dz-notes-list dz-source-list'
        }
        heading={label}
        headingLevel={headingLevel}
        backLabel={backLabel}
        render={(source) => <Entry source={source} />}
      />
    </Context>
  )
}

export interface CiteProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children' | 'id'> {
  /** The id of a source in the `References` around it. */
  id: string
  label?: ((number: number, title: string) => string) | undefined
  missingLabel?: string | undefined
}

export function Cite({
  id,
  label = (number, title) => `Reference ${number}: ${title}`,
  missingLabel = 'missing reference',
  className,
  ...rest
}: CiteProps) {
  const mark = useMarkOf(Context, id)
  if (!mark)
    return (
      <span
        {...rest}
        className={className ? `dz-mark dz-mark-missing ${className}` : 'dz-mark dz-mark-missing'}
      >
        [{missingLabel}: {id}]
      </span>
    )
  const { item, number, anchor, target } = mark
  return (
    <span {...rest} className={className ? `dz-mark ${className}` : 'dz-mark'}>
      <HoverCard
        trigger={
          <a id={anchor} href={`#${target}`} aria-label={label(number, item.title)}>
            [{number}]
          </a>
        }
      >
        <p className="dz-source-preview">{item.title}</p>
        <p className="dz-source-preview-by">
          {names(item.authors)} ({item.year}){item.venue ? `. ${item.venue}` : null}
        </p>
      </HoverCard>
    </span>
  )
}
