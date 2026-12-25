import type { ComponentPropsWithoutRef, ReactNode } from 'react'
import { NumberedList, numberedContext, useMarkOf, useNumbered } from './numbered'
import './numbered.css'

export interface Footnote {
  id: string
  content: ReactNode
}

const Context = numberedContext<Footnote>()

export interface FootnotesProps extends ComponentPropsWithoutRef<'section'> {
  /** Numbered in this order. */
  items: readonly Footnote[]
  /** The text that holds the `FootnoteRef` marks. The list follows it. */
  children?: ReactNode
  label?: string | undefined
  headingLevel?: 2 | 3 | 4 | undefined
  backLabel?: ((number: number, place: number) => string) | undefined
}

export function Footnotes({
  items,
  children,
  label = 'Footnotes',
  headingLevel = 2,
  backLabel = (number, place) => `Back to the text, footnote ${number}, place ${place}`,
  className,
  ...rest
}: FootnotesProps) {
  const list = useNumbered(items)
  return (
    <Context value={list}>
      {children}
      <NumberedList
        {...rest}
        list={list}
        className={className ? `dz-notes-list ${className}` : 'dz-notes-list'}
        heading={label}
        headingLevel={headingLevel}
        backLabel={backLabel}
        render={(item) => item.content}
      />
    </Context>
  )
}

export interface FootnoteRefProps extends Omit<ComponentPropsWithoutRef<'sup'>, 'children' | 'id'> {
  /** The id of the note in `Footnotes`. */
  id: string
  label?: ((number: number) => string) | undefined
  missingLabel?: string | undefined
}

export function FootnoteRef({
  id,
  label = (number) => `Footnote ${number}`,
  missingLabel = 'missing footnote',
  className,
  ...rest
}: FootnoteRefProps) {
  const mark = useMarkOf(Context, id)
  if (!mark)
    return (
      <sup
        {...rest}
        className={className ? `dz-mark dz-mark-missing ${className}` : 'dz-mark dz-mark-missing'}
      >
        [{missingLabel}: {id}]
      </sup>
    )
  return (
    <sup {...rest} className={className ? `dz-mark ${className}` : 'dz-mark'}>
      <a id={mark.anchor} href={`#${mark.target}`} aria-label={label(mark.number)}>
        {mark.number}
      </a>
    </sup>
  )
}
