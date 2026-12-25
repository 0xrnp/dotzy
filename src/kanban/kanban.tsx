import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { ScrollArea } from '../scroll-area'
import { moveTo, namesOf } from '../sortable-list/arrange'
import { Handle, type HandleStep } from '../sortable-list/handle'
import { type SortMove, useSorting } from '../sortable-list/use-sorting'
import { Wire } from '../wire'
import './kanban.css'

export interface KanbanColumn {
  key: string
  title: string
  /** Takes no more cards than this. More than that can still be in it from before. */
  limit?: number | undefined
  /** Colour of its wire: a name from the theme or any CSS colour. */
  color?: Tone | undefined
}

/** A column by its key, and a place in it that counts from 0. */
export interface KanbanPlace {
  column: string
  index: number
}

export interface KanbanMove {
  from: KanbanPlace
  to: KanbanPlace
}

/** The cards of each column, by the key of the column. */
export type KanbanValue<Item> = Readonly<Record<string, readonly Item[]>>

export interface KanbanLabels {
  /** Names the handle of a card. */
  handle: (name: string) => string
  /** How to move a card without a pointer. Read out with the handle. */
  help: string
  /** Beside the title of a column. */
  count: (cards: number, limit: number | undefined) => string
  /** Read out when a card is picked up. `at` counts from 1. */
  lifted: (name: string, column: string, at: number, count: number) => string
  moved: (name: string, column: string, at: number, count: number) => string
  dropped: (name: string, column: string, at: number, count: number) => string
  /** Escape was pressed, or it was put down where it was. */
  returned: (name: string, column: string, at: number, count: number) => string
  /** The move failed, and the card is back in this column. */
  failed: (name: string, column: string) => string
  up: string
  down: string
  previous: string
  next: string
}

export interface KanbanProps<Item>
  extends Omit<
    ComponentPropsWithoutRef<'div'>,
    'children' | 'defaultValue' | 'dir' | 'aria-label'
  > {
  /** Names the board for assistive technology. */
  label: string
  /** The columns in their order. */
  columns: readonly KanbanColumn[]
  value?: KanbanValue<Item> | undefined
  defaultValue?: KanbanValue<Item> | undefined
  /** Called with all cards when one is put down, and again when it has to go back. */
  onValueChange?: ((value: Record<string, Item[]>, move: KanbanMove) => void) | undefined
  /**
   * Saves a move. Return a promise, and the card shows that it is on its way. When that fails, the
   * card goes back to where it was.
   */
  onMove?: ((item: NoInfer<Item>, move: KanbanMove) => unknown) | undefined
  /**
   * Called when `onMove` fails, also once the board is gone. Without it the error goes to the global
   * error handler.
   */
  onMoveError?: ((error: unknown, item: NoInfer<Item>, move: KanbanMove) => void) | undefined
  /** What makes a card itself, such as its id. */
  itemKey: (item: NoInfer<Item>, index: number) => string | number
  /** What a card is called when it is moved and read out. */
  itemLabel: (item: NoInfer<Item>) => string
  /** Draws a card. Shows `itemLabel` when left out. */
  renderItem?: ((item: NoInfer<Item>) => ReactNode) | undefined
  disabled?: boolean | undefined
  /** Stands in a column without cards. */
  emptyText?: ReactNode
  headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined
  labels?: Partial<KanbanLabels> | undefined
}

/** How long the broken wire of a card that came back is shown, in milliseconds. */
const FAILED_FOR = 2400
/** Not only a `Promise`: queries often have a `then` of their own, and start with it. */
const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'
const NONE: KanbanValue<never> = {}
const HEAD = { taper: false, swell: 0.6, sag: 4, gap: 6, every: 70 } as const
const CARD = { taper: false, swell: 0.6, sag: 3, gap: 6, every: 70 } as const

const labelsIn = (locale: string | undefined): KanbanLabels => {
  const number = (n: number) => n.toLocaleString(locale)
  const place = (column: string, at: number, count: number) =>
    `${column}, ${number(at)} of ${number(count)}`
  return {
    handle: (name) => `Move ${name}`,
    help: 'Press to pick up, then use the arrow keys. Press again to put down, or Escape to put back.',
    count: (cards, limit) =>
      limit === undefined ? number(cards) : `${number(cards)} of ${number(limit)}`,
    lifted: (name, column, at, count) => `${name} picked up. ${place(column, at, count)}`,
    moved: (_, column, at, count) => place(column, at, count),
    dropped: (name, column, at, count) => `${name} put down. ${place(column, at, count)}`,
    returned: (name, column, at, count) => `${name} is where it was. ${place(column, at, count)}`,
    failed: (name, column) => `${name} could not be moved, and is back in ${column}`,
    up: 'Up',
    down: 'Down',
    previous: 'Previous column',
    next: 'Next column',
  }
}

/** Cards in columns, moved with a mouse, a finger or keys. */
export function Kanban<Item>({
  label,
  columns,
  value,
  defaultValue = NONE,
  onValueChange,
  onMove,
  onMoveError,
  itemKey,
  itemLabel,
  renderItem = itemLabel,
  disabled = false,
  emptyText = 'Nothing here',
  headingLevel = 3,
  labels,
  className,
  ...rest
}: KanbanProps<Item>) {
  const Heading = `h${headingLevel}` as const
  const words = { ...labelsIn(useLocale()), ...labels }
  const id = useId()
  const [kept, setKept] = useState(defaultValue)
  const all = value ?? kept
  /** Cards that are being saved, and cards that have just come back. */
  const [states, setStates] = useState<ReadonlyMap<string, 'busy' | 'failed'>>(new Map())
  const gone = useRef(false)
  useEffect(() => {
    gone.current = false
    return () => {
      gone.current = true
    }
  }, [])

  const taken = new Set<string>()
  const board = columns
    // Two columns with one key would share their cards.
    .filter(({ key }, i) => columns.findIndex((column) => column.key === key) === i)
    .map((column) => {
      const cards = all[column.key] ?? []
      const names = namesOf(cards, itemKey, taken)
      return { ...column, cards: cards.map((item, i) => ({ item, name: names[i] ?? '' })) }
    })
  const titleOf = (key: string) => board.find((column) => column.key === key)?.title ?? ''
  const cardOf = (name: string) =>
    board.flatMap(({ cards }) => cards).find((card) => card.name === name)

  const latest = useRef({ all, board, onValueChange, onMoveError, words })
  latest.current = { all, board, onValueChange, onMoveError, words }

  /** When a card stops showing that it failed. */
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>())
  const mark = (name: string, state: 'busy' | 'failed' | null) => {
    clearTimeout(timers.current.get(name))
    if (state === 'failed') {
      timers.current.set(
        name,
        setTimeout(() => mark(name, null), FAILED_FOR),
      )
    }
    setStates((old) => {
      const next = new Map(old)
      if (state === null) next.delete(name)
      else next.set(name, state)
      return next
    })
  }

  const put = (name: string, { from, to }: KanbanMove) => {
    const now = latest.current
    const source = now.board.find(({ key }) => key === from.column)
    const at = source?.cards.findIndex((card) => card.name === name) ?? -1
    const [card] = source?.cards.slice(at, at + 1) ?? []
    // Someone else has moved it in the meantime.
    if (at < 0 || !card) return false
    const cardsOf = (key: string) => [...(now.all[key] ?? [])]
    const next: Record<string, Item[]> = Object.fromEntries(
      Object.keys(now.all).map((key) => [key, cardsOf(key)]),
    )
    if (from.column === to.column) next[to.column] = moveTo(cardsOf(from.column), at, to.index)
    else {
      next[from.column] = cardsOf(from.column).filter((_, i) => i !== at)
      const into = cardsOf(to.column)
      next[to.column] = [...into.slice(0, to.index), card.item, ...into.slice(to.index)]
    }
    setKept(next)
    now.onValueChange?.(next, { from: { column: from.column, index: at }, to })
    return true
  }

  const drop = ({ key: name, from, to }: SortMove) => {
    const item = cardOf(name)?.item
    const move: KanbanMove = {
      from: { column: from.list, index: from.index },
      to: { column: to.list, index: to.index },
    }
    if (item === undefined || !put(name, move) || !onMove) return
    const fail = (error: unknown) => {
      if (!gone.current) {
        sorting.keepFocus(name)
        if (put(name, { from: move.to, to: move.from })) {
          mark(name, 'failed')
          const { words: say } = latest.current
          sorting.announce(say.failed(itemLabel(item), titleOf(move.from.column)))
        } else mark(name, null)
      }
      ;(latest.current.onMoveError ?? reportError)(error, item, move)
    }
    try {
      const result = onMove(item, move)
      if (!isThenable(result)) return
      mark(name, 'busy')
      Promise.resolve(result).then(() => mark(name, null), fail)
    } catch (error) {
      // Once the page has the first change, so that it can take it back.
      queueMicrotask(() => fail(error))
    }
  }

  const isFull = (key: string) => {
    const column = board.find((one) => one.key === key)
    return column?.limit !== undefined && column.cards.length >= column.limit
  }
  const sorting = useSorting({
    lists: board.map(({ key, cards }) => ({ key, rows: cards.map(({ name }) => name) })),
    disabled,
    free: true,
    allows: (column) => !isFull(column),
    locked: (name) => states.get(name) === 'busy',
    onDrop: drop,
    say: ({ kind, key, place, count }) => {
      const card = cardOf(key)
      if (!card) return ''
      return words[kind](itemLabel(card.item), titleOf(place.list), place.index + 1, count)
    },
  })
  const { held } = sorting
  const home = held
    ? board.find(({ cards }) => cards.some(({ name }) => name === held.key))?.key
    : undefined

  const steps: HandleStep[] = [
    { label: words.previous, icon: 'left', by: [0, -1] },
    { label: words.up, icon: 'up', by: [-1, 0] },
    { label: words.down, icon: 'down', by: [1, 0] },
    { label: words.next, icon: 'right', by: [0, 1] },
  ]

  return (
    <div {...rest} className={className ? `dw-kanban ${className}` : 'dw-kanban'}>
      <ScrollArea label={label}>
        <div ref={sorting.root} className="dw-kanban-board" data-sort-root data-sorting={held?.by}>
          <div ref={sorting.slot} className="dw-sort-slot" aria-hidden="true" />
          {board.map(({ key, title, limit, color, cards }, i) => {
            const over = limit !== undefined && cards.length > limit
            const target = held?.to.list === key
            return (
              <div
                key={key}
                className="dw-kanban-column"
                data-target={target || undefined}
                data-closed={(held && key !== home && isFull(key)) || undefined}
              >
                <div className="dw-kanban-head">
                  <Heading id={`${id}-${i}`} className="dw-kanban-title">
                    {title}
                  </Heading>
                  <span className="dw-kanban-count" data-over={over || undefined}>
                    {words.count(cards.length, limit)}
                  </span>
                  <Wire
                    className="dw-kanban-wire"
                    signal={over ? 'strained' : target ? 'lit' : 'idle'}
                    value={limit && !target ? cards.length / limit : undefined}
                    color={color}
                    options={HEAD}
                  />
                </div>
                <ul className="dw-kanban-list" aria-labelledby={`${id}-${i}`} data-sort-list={key}>
                  {cards.length === 0 ? <li className="dw-kanban-empty">{emptyText}</li> : null}
                  {cards.map(({ item, name }) => {
                    const own = held?.key === name
                    const state = states.get(name)
                    return (
                      <li
                        key={name}
                        className="dw-kanban-card"
                        data-sort-row={name}
                        data-held={own ? held?.by : undefined}
                        data-state={state}
                        aria-busy={state === 'busy' || undefined}
                        onPointerDown={(event) => sorting.press(event, name)}
                      >
                        <Handle
                          name={name}
                          label={words.handle(itemLabel(item))}
                          helpId={`${id}-help`}
                          sorting={sorting}
                          disabled={disabled}
                          locked={state === 'busy'}
                          steps={steps}
                        />
                        <div className="dw-kanban-content">{renderItem(item)}</div>
                        {own || state ? (
                          <Wire
                            className="dw-kanban-card-wire"
                            signal={own ? 'lit' : state}
                            color={own ? undefined : color}
                            options={CARD}
                          />
                        ) : null}
                      </li>
                    )
                  })}
                </ul>
              </div>
            )
          })}
        </div>
      </ScrollArea>
      <span id={`${id}-help`} hidden>
        {words.help}
      </span>
      <span className="dw-hidden" aria-live="assertive">
        {sorting.news}
      </span>
    </div>
  )
}
