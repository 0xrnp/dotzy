import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  type Ref,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { ScrollArea } from '../scroll-area'
import { JumpButton } from '../scroll-area/follow'
import { Toggle } from '../toggle'
import { FindBar, type FindLabels, findLabels, nextFound, useFound } from './find'
import { useMarks } from './marks'
import { More, useMore } from './more'
import { useVirtualRows, type VirtualListAlign } from './use-virtual-rows'
import './virtual-list.css'

export interface VirtualListHandle {
  /** Brings a row into view, by its place in `items`. `nearest` moves no more than it must. */
  scrollTo: (index: number, align?: VirtualListAlign) => void
  /** Moves the focus to the first thing in a row that takes it, also in a row out of view. */
  focus: (index: number) => void
  /** Stops following the end, as if the reader had scrolled. Call it before a row is opened. */
  stay: () => void
}

export interface VirtualListLabels extends FindLabels {
  /** The button that goes back to the end. `rows` have been added since the reader left. */
  jump: (rows: number) => string
  /** Shows only the rows that were found. */
  only: string
  /** Stands at the end while `onEndReached` works. */
  loading?: string | undefined
  /** Stands at the end when `onEndReached` failed. */
  loadFailed?: string | undefined
  /** The button that calls `onEndReached` once more. */
  retry?: string | undefined
}

export interface VirtualListProps<Item>
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'aria-label'> {
  /** Names the list for assistive technology. */
  label: string
  /** All of them. Only the rows in view, and a few around them, are on the page. */
  items: readonly Item[]
  /** What makes a row itself, such as its id. It keeps its place by this. */
  itemKey: (item: NoInfer<Item>, index: number) => string | number
  /** Draws a row, with its place among those that are shown. It may have any height, and change it. */
  renderItem: (item: NoInfer<Item>, index: number) => ReactNode
  /** The list is as high as its rows, up to this. A number is in pixels. */
  height?: number | string | undefined
  /** A usual row in pixels, for the length of the bar before the rows have been seen. */
  estimateHeight?: number | undefined
  /** The text of a row. With it there is a field to find rows, also those that are not in view. */
  searchBy?: ((item: NoInfer<Item>) => string) | undefined
  /** Adds a switch beside that field, to show only the rows that were found. */
  filterable?: boolean | undefined
  /** Called with each row that was found and brought into view, such as to open it. The text is in lower case. */
  onFind?: ((item: NoInfer<Item>, text: string) => void) | undefined
  /**
   * Called when the end is in view or close to it, to add more rows to `items`: once for each number
   * of items, also when there are none yet. Return a promise, and the end says that it is loading, or
   * that it failed with a button to try again. Leave it out when there is no more. It is not called
   * while `follow` is on, nor while only the found rows are shown.
   */
  onEndReached?: (() => unknown) | undefined
  /** Keeps the end in view while rows are added, until the reader scrolls away. */
  follow?: boolean | undefined
  /** A line between the rows. */
  dividers?: boolean | undefined
  emptyText?: ReactNode
  labels?: Partial<VirtualListLabels> | undefined
  /** For bringing a row into view. */
  ref?: Ref<VirtualListHandle> | undefined
}

const labelsIn = (locale: string | undefined) => ({
  ...findLabels(locale),
  jump: (rows: number) =>
    rows === 0
      ? 'Back to the end'
      : `${rows.toLocaleString(locale)} new ${rows === 1 ? 'row' : 'rows'}`,
  only: 'Only these',
  loading: 'Loading more',
  loadFailed: 'Could not load more.',
  retry: 'Try again',
})

interface RowProps<Item> {
  item: Item
  index: number
  id: string
  count: number
  /** Distance from the top. Nothing on a server, where the rows follow each other by themselves. */
  top: number | undefined
  found: boolean
  render: (item: Item, index: number) => ReactNode
}

function Row<Item>({ item, index, id, count, top, found, render }: RowProps<Item>) {
  // Scrolling renders every row in view again, and most of them are as they were.
  const content = useMemo(() => render(item, index), [render, item, index])
  return (
    <li
      className="dz-virtual-row"
      data-key={id}
      data-first={index === 0 || undefined}
      data-found={found || undefined}
      aria-posinset={index + 1}
      aria-setsize={count}
      style={top === undefined ? undefined : { top }}
    >
      {content}
    </li>
  )
}

/** A list of any length. Scrolling, finding and Tab work as if every row were there. */
export function VirtualList<Item>({
  label,
  items: all,
  itemKey,
  renderItem,
  height = 360,
  estimateHeight = 44,
  searchBy,
  filterable = false,
  onFind,
  onEndReached,
  follow = false,
  dividers = true,
  emptyText = 'Nothing here yet',
  labels,
  className,
  ref,
  ...rest
}: VirtualListProps<Item>) {
  const live = useLive()
  const words = { ...labelsIn(useLocale()), ...labels }
  const [query, setQuery] = useState('')
  const [only, setOnly] = useState(false)
  const { found: places, wanted } = useFound(all, searchBy, searchBy ? query : '')
  const filtered = only && wanted !== ''
  const { items, found } = useMemo(() => {
    if (!filtered) return { items: all, found: places }
    const some = places.flatMap((index) => all.slice(index, index + 1))
    return { items: some, found: some.map((_, i) => i) }
  }, [filtered, all, places])

  const virtual = useVirtualRows({ items, itemKey, estimateHeight, follow })
  const { rows, list, box, following, away, toEnd, scrollTo, focus, stay } = virtual
  const more = useMore({
    load: onEndReached,
    rows,
    waits: filtered || follow,
    nearEnd: virtual.nearEnd,
  })
  const loads = onEndReached ? more.now : null
  const [left, setLeft] = useState<number | null>(null)
  if (following && left !== null) setLeft(null)
  if (follow && !following && left === null) setLeft(items.length)

  const [chosen, setChosen] = useState<string | null>(null)
  const chosenAt = chosen === null ? -1 : rows.indexOf(chosen)
  useMarks(() => list.current, wanted)

  useImperativeHandle(ref, () => ({ scrollTo, focus, stay }))

  const move = (step: 1 | -1) => {
    // Without a chosen one it goes on from what is in view.
    const next = nextFound(found, chosenAt >= 0 ? chosenAt : null, virtual.first(), step)
    if (next === undefined) return
    setChosen(rows.keys[next] ?? null)
    // A row that is opened next needs room below it as well.
    if (onFind) scrollTo(next, 'center')
    else virtual.reveal(next)
    for (const item of items.slice(next, next + 1)) onFind?.(item, wanted)
  }
  const latestMove = useRef(move)
  latestMove.current = move
  // Another text is looked for, so the first one with it is shown.
  useEffect(() => {
    setChosen(null)
    if (wanted) latestMove.current(1)
  }, [wanted])

  return (
    <div {...rest} className={className ? `dz-virtual ${className}` : 'dz-virtual'}>
      {searchBy ? (
        <FindBar
          query={query}
          onQueryChange={setQuery}
          at={chosenAt < 0 ? -1 : found.indexOf(chosenAt)}
          count={found.length}
          onMove={move}
          labels={words}
        >
          {filterable ? (
            <Toggle pressed={only} onPressedChange={setOnly}>
              {words.only}
            </Toggle>
          ) : null}
        </FindBar>
      ) : null}
      <ScrollArea
        label={label}
        className="dz-virtual-area"
        style={{ maxHeight: height }}
        onKeyDown={virtual.onKeyDown}
      >
        <ul
          ref={(element) => {
            list.current = element
          }}
          className="dz-virtual-list"
          data-placed={live || undefined}
          data-dividers={dividers || undefined}
          style={live ? { height: rows.total } : undefined}
          onFocus={virtual.onFocus}
          onBlur={virtual.onBlur}
        >
          {virtual.places.map(({ item, index }) => (
            <Row
              key={rows.keys[index]}
              item={item}
              index={index}
              id={rows.keys[index] ?? ''}
              count={items.length}
              top={live ? virtual.topOf(index) : undefined}
              found={index === chosenAt}
              render={renderItem}
            />
          ))}
        </ul>
        {items.length === 0 && !loads ? <p className="dz-virtual-empty">{emptyText}</p> : null}
        {onEndReached ? (
          <More
            ref={virtual.below}
            now={loads}
            words={{
              busy: words.loading ?? '',
              failed: words.loadFailed ?? '',
              retry: words.retry ?? '',
            }}
            onRetry={more.ask}
            shift={virtual.shift}
          />
        ) : null}
      </ScrollArea>
      <JumpButton
        shown={away}
        onClick={() => {
          toEnd()
          box()?.focus({ preventScroll: true })
        }}
      >
        {words.jump(Math.max(0, items.length - (left ?? items.length)))}
      </JumpButton>
    </div>
  )
}
