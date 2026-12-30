import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import { type Loaded, type TreeItem, type TreeRow, visibleRows } from './rows'
import './tree.css'

export interface TreeProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'onSelect' | 'aria-label'> {
  /** Names the tree for assistive technology. */
  label: string
  items: readonly TreeItem[]
  /** Id of the chosen item, when the page keeps it. Null is none. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  /** Called with the item that was chosen. */
  onSelect?: ((id: string, item: TreeItem) => void) | undefined
  /** The ids of the open items. */
  expanded?: readonly string[] | undefined
  defaultExpanded?: readonly string[] | undefined
  onExpandedChange?: ((ids: readonly string[]) => void) | undefined
  /** Fetches the children of a `lazy` item. They are kept until the tree is removed. */
  loadChildren?: ((item: TreeItem, signal: AbortSignal) => Promise<readonly TreeItem[]>) | undefined
  /** Called when `loadChildren` rejects. Without it the error goes to the global error handler. */
  onLoadError?: ((error: unknown, item: TreeItem) => void) | undefined
  emptyText?: string | undefined
  loadingText?: string | undefined
  /** On the row that takes the place of the children. Pressing it tries again. */
  failedText?: string | undefined
}

const WIRE = { strands: 1, sag: 5, gap: 5, every: 30 } as const
/** A pause this long starts a new word when typing to jump. */
const TYPING_PAUSE = 600

const keyOf = ({ item, kind }: TreeRow) => (kind === 'item' ? item.id : `${item.id} ${kind}`)

interface RowProps {
  row: TreeRow
  selected: boolean
  tabbable: boolean
  text: string
}

const sameRow = (a: RowProps, b: RowProps) =>
  a.selected === b.selected &&
  a.tabbable === b.tabbable &&
  a.text === b.text &&
  a.row.item === b.row.item &&
  a.row.open === b.row.open &&
  a.row.level === b.row.level &&
  a.row.position === b.row.position &&
  a.row.siblings === b.row.siblings &&
  a.row.up === b.row.up &&
  a.row.down === b.row.down &&
  a.row.across === b.row.across &&
  a.row.passing.every(({ rail }, i) => rail === b.row.passing[i]?.rail)

// Events are handled by the tree, so an arrow key renders two rows and not two thousand.
const Row = memo(function Row({ row, selected, tabbable, text }: RowProps) {
  const { item, kind, level, open, passing, up, down, across } = row
  const content = (
    <>
      <span className="dz-tree-rails" aria-hidden="true">
        {passing.map(({ level: outer, rail }) => (
          <span key={outer} data-up={rail} data-down={rail} />
        ))}
        {level > 1 ? (
          <span data-up={up} data-down={down} data-across={across}>
            <span className="dz-tree-across" />
          </span>
        ) : null}
      </span>
      {kind === 'item' ? (
        <span className="dz-tree-toggle" data-open={open} aria-hidden="true">
          {open === undefined ? null : <Icon name="right" />}
        </span>
      ) : (
        <Wire
          className="dz-tree-wire"
          signal={kind === 'loading' ? 'busy' : 'failed'}
          options={WIRE}
        />
      )}
      <span className="dz-tree-label">{text}</span>
    </>
  )
  if (kind === 'loading') {
    // Not an item, because there is nothing to do on it. The status below the tree says it.
    return (
      <div className="dz-tree-row" data-kind={kind} aria-hidden="true">
        {content}
      </div>
    )
  }
  return (
    <div
      role="treeitem"
      className="dz-tree-row"
      data-key={keyOf(row)}
      data-kind={kind}
      tabIndex={tabbable ? 0 : -1}
      aria-level={level}
      aria-posinset={row.position}
      aria-setsize={row.siblings}
      aria-expanded={open}
      aria-selected={kind === 'item' && selected}
      aria-disabled={item.disabled || undefined}
    >
      {content}
    </div>
  )
}, sameRow)

export function Tree({
  label,
  items,
  selected: controlledSelected,
  defaultSelected = null,
  onSelect,
  expanded: controlledExpanded,
  defaultExpanded = [],
  onExpandedChange,
  loadChildren,
  onLoadError,
  emptyText = 'Nothing here',
  loadingText = 'Loading',
  failedText = 'Could not load. Try again',
  className,
  onClick,
  onKeyDown,
  onFocus,
  ...rest
}: TreeProps) {
  const [ownSelected, setOwnSelected] = useState(defaultSelected)
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded)
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Loaded>>(new Map())
  const [focused, setFocused] = useState<string | null>(null)
  const root = useRef<HTMLDivElement>(null)
  const asking = useRef(new Map<string, AbortController>())
  const typed = useRef({ text: '', at: 0 })

  const selected = controlledSelected === undefined ? ownSelected : controlledSelected
  const expanded = controlledExpanded ?? ownExpanded
  const rows = useMemo(
    () => visibleRows(items, new Set(expanded), selected, loaded),
    [items, expanded, selected, loaded],
  )
  const reachable = rows.filter(({ kind }) => kind !== 'loading')
  const tabbable =
    reachable.find((row) => keyOf(row) === focused) ??
    reachable.find((row) => row.item.id === selected) ??
    reachable[0]

  const latest = useRef({ loadChildren, onLoadError })
  latest.current = { loadChildren, onLoadError }
  useEffect(() => {
    const ask = async (item: TreeItem) => {
      const { loadChildren: load } = latest.current
      if (!load) return
      const controller = new AbortController()
      asking.current.set(item.id, controller)
      let answer: Loaded
      try {
        answer = await load(item, controller.signal)
      } catch (error) {
        answer = 'failed'
        if (!controller.signal.aborted) (latest.current.onLoadError ?? reportError)(error, item)
      }
      if (controller.signal.aborted) return
      asking.current.delete(item.id)
      setLoaded((now) => new Map(now).set(item.id, answer))
    }
    for (const { kind, item } of rows) {
      if (kind === 'loading' && !asking.current.has(item.id)) void ask(item)
    }
  }, [rows])
  useEffect(() => {
    const running = asking.current
    return () => {
      for (const controller of running.values()) controller.abort()
      running.clear()
    }
  }, [])

  const focus = (row: TreeRow | undefined) => {
    if (!row) return
    root.current
      ?.querySelector<HTMLElement>(`[role="treeitem"][data-key="${CSS.escape(keyOf(row))}"]`)
      ?.focus()
  }
  const expand = (next: readonly string[]) => {
    setOwnExpanded(next)
    onExpandedChange?.(next)
  }
  const toggle = ({ item, open }: TreeRow) =>
    expand(open ? expanded.filter((id) => id !== item.id) : [...expanded, item.id])
  const act = ({ item, kind }: TreeRow) => {
    if (kind === 'failed') {
      // The row this was pressed on goes away, so the item it belongs to takes the focus.
      focus(rows.find((row) => row.kind === 'item' && row.item === item))
      setLoaded((now) => new Map([...now].filter(([id]) => id !== item.id)))
    } else if (!item.disabled) {
      setOwnSelected(item.id)
      onSelect?.(item.id, item)
    }
  }
  const rowOf = (target: EventTarget) => {
    const element = target instanceof Element ? target.closest('[role="treeitem"]') : null
    const key = element?.getAttribute('data-key')
    return reachable.find((row) => keyOf(row) === key)
  }

  const press = (event: MouseEvent<HTMLDivElement>) => {
    onClick?.(event)
    const row = rowOf(event.target)
    if (!row || event.defaultPrevented) return
    const onToggle = event.target instanceof Element && event.target.closest('.dz-tree-toggle')
    if (onToggle && row.open !== undefined) toggle(row)
    else act(row)
  }

  const jump = (key: string, from: number) => {
    const now = Date.now()
    const { text, at } = typed.current
    const word = (now - at < TYPING_PAUSE ? text : '') + key.toLocaleLowerCase()
    typed.current = { text: word, at: now }
    // The same letter again means the next item that starts with it.
    const repeated = [...word].every((letter) => letter === word[0])
    const wanted = repeated ? (word[0] ?? '') : word
    const start = repeated ? from + 1 : from
    const order = [...reachable.slice(start), ...reachable.slice(0, start)]
    focus(order.find(({ item }) => item.label.toLocaleLowerCase().startsWith(wanted)))
  }

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDown?.(event)
    const row = rowOf(event.target)
    if (!row || event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey) return
    const at = reachable.indexOf(row)
    const typing = Date.now() - typed.current.at < TYPING_PAUSE
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    switch (event.key) {
      case 'ArrowDown':
        focus(reachable[at + 1])
        break
      case 'ArrowUp':
        focus(reachable[at - 1])
        break
      case 'Home':
        focus(reachable[0])
        break
      case 'End':
        focus(reachable.at(-1))
        break
      case rtl ? 'ArrowLeft' : 'ArrowRight':
        if (row.open === false) toggle(row)
        else if (row.open && reachable[at + 1]?.parent === row.item.id) focus(reachable[at + 1])
        break
      case rtl ? 'ArrowRight' : 'ArrowLeft':
        if (row.open) toggle(row)
        else focus(rows.find(({ kind, item }) => kind === 'item' && item.id === row.parent))
        break
      case '*': {
        const closed = rows.filter((other) => other.parent === row.parent && other.open === false)
        if (closed.length > 0) expand([...expanded, ...closed.map(({ item }) => item.id)])
        break
      }
      case 'Enter':
        act(row)
        break
      default:
        if (event.key === ' ' && !typing) act(row)
        else if (event.key.length === 1) jump(event.key, at)
        else return
    }
    event.preventDefault()
  }

  const waiting = rows.some(({ kind }) => kind === 'loading')
  const broken = rows.some(({ kind }) => kind === 'failed')
  return (
    <div className={className ? `dz-tree ${className}` : 'dz-tree'}>
      <div
        {...rest}
        ref={root}
        role="tree"
        aria-label={label}
        onClick={press}
        onKeyDown={keyDown}
        onFocus={(event) => {
          onFocus?.(event)
          const row = rowOf(event.target)
          if (row) setFocused(keyOf(row))
        }}
      >
        {rows.map((row) => (
          <Row
            key={keyOf(row)}
            row={row}
            selected={row.item.id === selected}
            tabbable={row === tabbable}
            text={
              row.kind === 'item'
                ? row.item.label
                : row.kind === 'failed'
                  ? failedText
                  : loadingText
            }
          />
        ))}
      </div>
      {items.length === 0 ? <p className="dz-tree-empty">{emptyText}</p> : null}
      <span role="status" className="dz-hidden">
        {waiting ? loadingText : broken ? failedText : null}
      </span>
    </div>
  )
}
