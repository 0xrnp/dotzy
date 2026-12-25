import { type ComponentPropsWithoutRef, type ReactNode, useId, useState } from 'react'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import { moveTo, namesOf } from './arrange'
import { Handle, type HandleStep } from './handle'
import { useSorting } from './use-sorting'
import './sortable-list.css'

export interface SortableListLabels {
  /** Names the handle of a row. */
  handle: (name: string) => string
  /** How to move a row without a pointer. Read out with the handle. */
  help: string
  /** Read out when a row is picked up. `at` counts from 1. */
  lifted: (name: string, at: number, count: number) => string
  moved: (name: string, at: number, count: number) => string
  dropped: (name: string, at: number, count: number) => string
  /** Escape was pressed, or it was put down where it was. */
  returned: (name: string, at: number, count: number) => string
  up: string
  down: string
}

/** Places count from 0. */
export interface SortableListMove {
  from: number
  to: number
}

export interface SortableListProps<Item>
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'defaultValue' | 'aria-label'> {
  /** Names the list for assistive technology. */
  label: string
  /** The rows in their order, when the page keeps it. */
  value?: readonly Item[] | undefined
  defaultValue?: readonly Item[] | undefined
  /** Called with the rows in the new order, once a row is put down. */
  onValueChange?: ((value: Item[], move: SortableListMove) => void) | undefined
  /** What makes a row itself, such as its id. */
  itemKey: (item: NoInfer<Item>, index: number) => string | number
  /** What a row is called when it is moved and read out. */
  itemLabel: (item: NoInfer<Item>) => string
  /** Draws a row. Shows `itemLabel` when left out. */
  renderItem?: ((item: NoInfer<Item>, index: number) => ReactNode) | undefined
  disabled?: boolean | undefined
  emptyText?: ReactNode
  labels?: Partial<SortableListLabels> | undefined
}

const NONE: readonly never[] = []
const LIST = 'list'
const WIRE = { taper: false, swell: 0.6, sag: 3, gap: 6, every: 70 } as const

const labelsIn = (locale: string | undefined): SortableListLabels => {
  const place = (at: number, count: number) =>
    `${at.toLocaleString(locale)} of ${count.toLocaleString(locale)}`
  return {
    handle: (name) => `Move ${name}`,
    help: 'Press to pick up, then use the up and down arrows. Press again to put down, or Escape to put back.',
    lifted: (name, at, count) => `${name} picked up, ${place(at, count)}`,
    moved: (_, at, count) => place(at, count),
    dropped: (name, at, count) => `${name} put down, ${place(at, count)}`,
    returned: (name, at, count) => `${name} is where it was, ${place(at, count)}`,
    up: 'Up',
    down: 'Down',
  }
}

/** A list whose rows can be put in another order, with a mouse, a finger or keys. */
export function SortableList<Item>({
  label,
  value,
  defaultValue = NONE,
  onValueChange,
  itemKey,
  itemLabel,
  renderItem = itemLabel,
  disabled = false,
  emptyText = 'Nothing here yet',
  labels,
  className,
  ...rest
}: SortableListProps<Item>) {
  const words = { ...labelsIn(useLocale()), ...labels }
  const help = useId()
  const [kept, setKept] = useState(defaultValue)
  const items = value ?? kept
  const names = namesOf(items, itemKey)
  const sorting = useSorting({
    lists: [{ key: LIST, rows: names }],
    disabled,
    onDrop: ({ from, to }) => {
      const next = moveTo(items, from.index, to.index)
      setKept(next)
      onValueChange?.(next, { from: from.index, to: to.index })
    },
    say: ({ kind, key, place, count }) => {
      const [item] = items.slice(names.indexOf(key))
      return item === undefined ? '' : words[kind](itemLabel(item), place.index + 1, count)
    },
  })
  const steps: HandleStep[] = [
    { label: words.up, icon: 'up', by: [-1, 0] },
    { label: words.down, icon: 'down', by: [1, 0] },
  ]
  return (
    <div {...rest} className={className ? `dz-sortable ${className}` : 'dz-sortable'}>
      <div
        ref={sorting.root}
        className="dz-sortable-area"
        data-sort-root
        data-sorting={sorting.held?.by}
      >
        <div ref={sorting.slot} className="dz-sort-slot" aria-hidden="true" />
        <ul className="dz-sortable-list" aria-label={label} data-sort-list={LIST}>
          {items.map((item, i) => {
            const name = names[i] ?? ''
            const held = sorting.held?.key === name
            return (
              <li
                key={name}
                className="dz-sortable-row"
                data-sort-row={name}
                data-held={held ? sorting.held?.by : undefined}
                onPointerDown={(event) => sorting.press(event, name)}
              >
                <Handle
                  name={name}
                  label={words.handle(itemLabel(item))}
                  helpId={help}
                  sorting={sorting}
                  disabled={disabled}
                  steps={steps}
                />
                <div className="dz-sortable-content">{renderItem(item, i)}</div>
                {held ? <Wire className="dz-sortable-wire" signal="lit" options={WIRE} /> : null}
              </li>
            )
          })}
        </ul>
      </div>
      {items.length === 0 ? <p className="dz-sortable-empty">{emptyText}</p> : null}
      <span id={help} hidden>
        {words.help}
      </span>
      <span className="dz-hidden" aria-live="assertive">
        {sorting.news}
      </span>
    </div>
  )
}
