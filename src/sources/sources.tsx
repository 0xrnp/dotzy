import {
  type ComponentPropsWithoutRef,
  createContext,
  type MouseEvent,
  type ReactNode,
  use,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { Button } from '../button'
import { HoverCard } from '../hover-card'
import { Icon } from '../look/icon'
import { useLive } from '../look/use-live'
import { type Numbered, useNumbered } from '../side-note/numbered'
import '../side-note/numbered.css'
import { readable } from '../thinking/visible'
import { placeOf, webLink } from './address'
import './sources.css'

export interface AnswerSource {
  id: string
  title: string
  /** Only a whole address with http or https becomes a link. A model can write anything here. */
  url?: string | undefined
  /** Where it is from. The name in the address stands before it, so that nobody is misled. */
  site?: string | undefined
  /** The words the answer leans on. */
  excerpt?: string | undefined
}

export interface SourcesLabels {
  /** Over the list. */
  heading: string
  mark: (number: number, title: string) => string
  back: (number: number, place: number) => string
  showAll: (count: number) => string
  showLess: string
  /** On a mark whose source has not come yet. */
  waiting: string
  /** On a mark that points at nothing, once the answer is complete. */
  missing: string
  /** In the place of a title that is empty. */
  untitled: string
}

const LABELS: SourcesLabels = {
  heading: 'Sources',
  mark: (number, title) => `Source ${number}: ${title}`,
  back: (number, place) => `Back to the text, source ${number}, place ${place}`,
  showAll: (count) => `Show all ${count}`,
  showLess: 'Show fewer',
  waiting: 'source on its way',
  missing: 'source not found',
  untitled: 'Untitled',
}

interface Shared {
  list: Numbered<AnswerSource>
  /** By id, counted from 1. */
  numbers: ReadonlyMap<string, number>
  words: SourcesLabels
  streaming: boolean
  /** Brings a source into the list if it is folded away. */
  reveal: (number: number) => void
}

const Context = createContext<Shared | null>(null)

const entryId = (prefix: string, number: number) => `${prefix}source-${number}`
const placeId = (prefix: string, number: number, place: number) =>
  `${prefix}mark-${number}-${place + 1}`

export interface SourcesProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** Numbered in this order. Add new ones at the end while the answer streams in. */
  sources: readonly AnswerSource[]
  /** The answer, with a `SourceMark` wherever it leans on a source. The list follows it. */
  children?: ReactNode
  /** While it is `streaming`, a mark whose source has not come yet waits for it. */
  state?: 'streaming' | 'done' | undefined
  /** How many are in the list before the rest is folded away. */
  shown?: number | undefined
  headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined
  labels?: Partial<SourcesLabels> | undefined
}

/** The sources of an answer: numbers in its text, and a list after it. */
export function Sources({
  className,
  sources,
  children,
  state = 'done',
  shown = 4,
  headingLevel = 3,
  labels,
  ...rest
}: SourcesProps) {
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])
  const live = useLive()
  // The same id twice is one source, or two entries would have the same number.
  const { items, numbers } = useMemo(() => {
    const byId = new Map(sources.toReversed().map((source) => [source.id, source]))
    const items: AnswerSource[] = []
    const numbers = new Map<string, number>()
    for (const { id } of sources) {
      const source = byId.get(id)
      if (!source || numbers.has(id)) continue
      items.push(source)
      numbers.set(id, items.length)
    }
    return { items, numbers }
  }, [sources])
  const list = useNumbered(items)
  const [whole, setWhole] = useState(false)
  const folds = items.length > shown + 1
  const reveal = useCallback(
    (number: number) => {
      // At once, because the browser goes there right after this.
      if (number > shown) flushSync(() => setWhole(true))
    },
    [shown],
  )
  const streaming = state === 'streaming'
  const shared = useMemo(
    () => ({ list, numbers, words, streaming, reveal }),
    [list, numbers, words, streaming, reveal],
  )
  const Heading = `h${headingLevel}` as const

  return (
    <Context value={shared}>
      <div {...rest} className={className ? `dz-sources ${className}` : 'dz-sources'}>
        {children}
        {items.length === 0 ? null : (
          <section className="dz-sources-end">
            <Heading className="dz-sources-heading">{words.heading}</Heading>
            <ol className="dz-sources-list">
              {items.map((source, i) => {
                const number = i + 1
                const href = webLink(source.url)
                const title = readable(source.title || words.untitled)
                const site = placeOf(href, readable(source.site ?? ''))
                // Without scripts the places are not counted, and nothing opens the list.
                const places = live ? (list.uses.get(source.id) ?? []) : []
                return (
                  <li
                    // Not its id, which a page may have forgotten. A number has only one source.
                    key={number}
                    id={entryId(list.prefix, number)}
                    tabIndex={-1}
                    hidden={live && folds && !whole && i >= shown}
                  >
                    <span className="dz-sources-number" aria-hidden="true">
                      {number}
                    </span>
                    <div className="dz-sources-about">
                      {href ? (
                        <a className="dz-sources-title" href={href}>
                          {title}
                        </a>
                      ) : (
                        <span className="dz-sources-title">{title}</span>
                      )}
                      {site ? <span className="dz-sources-site"> {site}</span> : null}
                      {source.excerpt ? (
                        <span className="dz-sources-excerpt">{readable(source.excerpt)}</span>
                      ) : null}
                    </div>
                    <span className="dz-sources-back">
                      {places.map((key, place) => (
                        <a
                          key={key}
                          className="dz-back"
                          href={`#${placeId(list.prefix, number, place)}`}
                          aria-label={words.back(number, place + 1)}
                        >
                          <Icon name="back" />
                          {places.length > 1 ? <sup>{place + 1}</sup> : null}
                        </a>
                      ))}
                    </span>
                  </li>
                )
              })}
            </ol>
            {live && folds ? (
              <Button
                variant="quiet"
                size="small"
                aria-expanded={whole}
                onClick={() => setWhole(!whole)}
              >
                {whole ? words.showLess : words.showAll(items.length)}
              </Button>
            ) : null}
          </section>
        )}
      </div>
    </Context>
  )
}

export interface SourceMarkProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children' | 'id'> {
  /** The id of a source in the `Sources` around it. */
  id: string
}

/** A number in the text. It shows its source to who points at it or comes with the keyboard. */
export function SourceMark({ id, className, ...rest }: SourceMarkProps) {
  const shared = use(Context)
  const key = useId()
  const register = shared?.list.register
  useEffect(() => register?.(id, key), [register, id, key])

  const words = shared?.words ?? LABELS
  const number = shared?.numbers.get(id)
  const source = number === undefined ? undefined : shared?.list.items[number - 1]
  if (!shared || !source || number === undefined) {
    const word = shared?.streaming ? words.waiting : words.missing
    return (
      <span
        title={word}
        {...rest}
        className={
          className ? `dz-mark dz-sources-unknown ${className}` : 'dz-mark dz-sources-unknown'
        }
      >
        <span aria-hidden="true">[?]</span>
        <span className="dz-hidden">({word})</span>
      </span>
    )
  }

  const { list, reveal } = shared
  const place = Math.max(0, list.uses.get(id)?.indexOf(key) ?? 0)
  const title = readable(source.title || words.untitled)
  const site = placeOf(webLink(source.url), readable(source.site ?? ''))
  const onClick = (event: MouseEvent) => {
    // In a new tab the page starts anew, so there is nothing to open here.
    if (!event.metaKey && !event.ctrlKey && !event.shiftKey) reveal(number)
  }
  return (
    <span {...rest} className={className ? `dz-mark ${className}` : 'dz-mark'}>
      <HoverCard
        delay={250}
        trigger={
          <a
            id={placeId(list.prefix, number, place)}
            href={`#${entryId(list.prefix, number)}`}
            aria-label={words.mark(number, title)}
            onClick={onClick}
          >
            [{number}]
          </a>
        }
      >
        <p className="dz-sources-card-title">{title}</p>
        {site ? <p className="dz-sources-card-site">{site}</p> : null}
        {source.excerpt ? (
          <p className="dz-sources-card-excerpt">{readable(source.excerpt)}</p>
        ) : null}
      </HoverCard>
    </span>
  )
}
