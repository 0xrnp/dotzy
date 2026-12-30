import { Field as Base } from '@base-ui/react/field'
import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type ReactNode,
  useDeferredValue,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Field } from '../field'
import { Head, joined, Messages, useHeld } from '../field/parts'
import { useReset } from '../field/use-reset'
import { HeldInput } from '../form/held-input'
import { useTell } from '../form/tell'
import { Dots } from '../look/dots'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import type { TreeItem } from '../tree/rows'
import { useMarks } from '../virtual-list/marks'
import { useVirtualRows } from '../virtual-list/use-virtual-rows'
import { Wire } from '../wire'
import {
  checkedIn,
  chosenIn,
  fewestIn,
  findNodes,
  freeLeaves,
  type Loaded,
  type Node,
  type Row,
  readNodes,
  rowsOf,
} from './nodes'
import '../scroll-area/scroll-area.css'
import '../tree/tree.css'
import './tree-picker.css'

export interface TreePickerLabels {
  search: string
  /** `count` is written in the visitor's language. */
  chosen: (count: string) => string
  noneChosen: string
  /** Said with the number of chosen ones that a search leaves out. */
  hidden: (count: string) => string
  /** `one` is true for a single one. */
  found: (count: string, one: boolean) => string
  notFound: string
  /** Said with a search while there are items whose children were never loaded. */
  notSearched: string
  empty: string
  loading: string
  loadingIn: (name: string) => string
  /** On the row that takes the place of the children. Pressing it tries again. */
  failed: string
  failedIn: (name: string) => string
}

export interface TreePickerProps
  extends Omit<
    ComponentPropsWithoutRef<'div'>,
    'children' | 'defaultValue' | 'onChange' | 'role' | 'aria-label' | 'aria-labelledby'
  > {
  label: ReactNode
  /** What there is to choose from. A disabled item keeps its state, and so does all that is in it. */
  items: readonly TreeItem[]
  /**
   * The ids of the chosen leaves, which are the items without children. The id of any other item
   * stands for everything in it, so the short list of `fewestNodes` can be given too.
   */
  value?: readonly string[] | undefined
  defaultValue?: readonly string[] | undefined
  /**
   * Called with every chosen leaf, in the order of the tree. Ids that the tree does not know stay in
   * it, at the end.
   */
  onValueChange?: ((value: string[]) => void) | undefined
  /** The ids of the items that are open at first. */
  defaultExpanded?: readonly string[] | undefined
  /**
   * Fetches the children of a `lazy` item. They are kept until the tree is removed. An item that is
   * chosen before that is in the value itself, and its children are chosen when they come.
   */
  loadChildren?: ((item: TreeItem, signal: AbortSignal) => Promise<readonly TreeItem[]>) | undefined
  /** Called when `loadChildren` rejects. Without it the error goes to the global error handler. */
  onLoadError?: ((error: unknown, item: TreeItem) => void) | undefined
  /** Has a field to search in. */
  searchable?: boolean | undefined
  /** The most height that the tree takes, in pixels. What does not fit is scrolled to. */
  height?: number | undefined
  description?: ReactNode
  error?: string | undefined
  /** It can still be opened and read. */
  disabled?: boolean | undefined
  required?: boolean | undefined
  requiredLabel?: ReactNode
  /** Submits the list of `fewestNodes` under this name, as JSON. */
  name?: string | undefined
  /** Id of the form it belongs to, when it stands outside of it. */
  form?: string | undefined
  /** How numbers are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  labels?: Partial<TreePickerLabels> | undefined
}

const LABELS: TreePickerLabels = {
  search: 'Search',
  chosen: (count) => `${count} chosen`,
  noneChosen: 'Nothing chosen',
  hidden: (count) => `${count} of them not shown now`,
  found: (count) => `${count} found`,
  notFound: 'Nothing found',
  notSearched: 'What was not opened yet is not searched.',
  empty: 'Nothing here',
  loading: 'Loading',
  loadingIn: (name) => `Loading ${name}`,
  failed: 'Could not load. Try again',
  failedIn: (name) => `${name} could not be loaded`,
}
const WIRE = { sag: 4, every: 70, still: true } as const
const ROW_WIRE = { strands: 1, sag: 5, gap: 5, every: 30 } as const
const ROW = 36
/** A pause this long starts a new word when typing to jump. */
const TYPING_PAUSE = 600
const NONE: readonly string[] = []
const keyOf = ({ key }: Row) => key

interface LineProps {
  row: Row
  tabbable: boolean
  locked: boolean
  text: string
  /** Undefined until the rows have been measured, while they are simply one below the other. */
  top: number | undefined
}

const sameLine = (a: LineProps, b: LineProps) =>
  a.tabbable === b.tabbable &&
  a.locked === b.locked &&
  a.text === b.text &&
  a.top === b.top &&
  (Object.keys(a.row) as (keyof Row)[]).every((key) => a.row[key] === b.row[key])

const Line = memo(function Line({ row, tabbable, locked, text, top }: LineProps) {
  const { key, node, kind, level, open, checked, passing, up, down, across } = row
  const content = (
    <>
      <span className="dz-tree-rails" aria-hidden="true">
        {(passing ? passing.split(' ') : []).map((rail, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: its place is what it is
          <span key={i} data-up={rail} data-down={rail} />
        ))}
        {level > 1 ? (
          <span data-up={up} data-down={down} data-across={across}>
            <span className="dz-tree-across" />
          </span>
        ) : null}
      </span>
      {kind === 'item' ? (
        <>
          <span className="dz-tree-toggle" data-open={open} aria-hidden="true">
            {open === undefined ? null : <Icon name="right" />}
          </span>
          <span
            className="dz-pick dz-tree-picker-box"
            data-checked={checked === true || undefined}
            data-indeterminate={checked === 'mixed' || undefined}
            data-disabled={locked || undefined}
            aria-hidden="true"
          >
            <Dots />
          </span>
        </>
      ) : (
        <Wire
          className="dz-tree-wire"
          signal={kind === 'loading' ? 'busy' : 'failed'}
          options={ROW_WIRE}
        />
      )}
      <span className="dz-tree-label" data-unmarked={kind === 'item' ? undefined : ''}>
        {text}
      </span>
    </>
  )
  const place = {
    'data-key': key,
    'data-kind': kind,
    style: top === undefined ? undefined : { top },
  }
  if (kind === 'loading') {
    // Not an item, because there is nothing to do on it. The status below the tree says it.
    return (
      <div {...place} className="dz-tree-picker-row" aria-hidden="true">
        {content}
      </div>
    )
  }
  return (
    <div
      {...place}
      role="treeitem"
      className="dz-tree-picker-row"
      tabIndex={tabbable ? 0 : -1}
      aria-level={level}
      aria-posinset={row.position}
      aria-setsize={row.siblings}
      aria-expanded={open}
      aria-checked={kind === 'item' ? checked : undefined}
      aria-disabled={(kind === 'item' && locked) || undefined}
      aria-busy={(open && node.unknown) || undefined}
    >
      {content}
    </div>
  )
}, sameLine)

/** Several things out of a tree, such as the folders to back up. */
export function TreePicker({
  label,
  className,
  items,
  value,
  defaultValue = NONE,
  onValueChange,
  defaultExpanded = NONE,
  loadChildren,
  onLoadError,
  searchable = true,
  height = 340,
  description,
  error,
  disabled = false,
  required = false,
  requiredLabel,
  name,
  form,
  locale,
  labels,
  ...rest
}: TreePickerProps) {
  const words = { ...LABELS, ...labels }
  const language = useLocale(locale)
  const count = useMemo(() => new Intl.NumberFormat(language), [language])
  const live = useLive()
  const [held, setHeld, ref] = useHeld(value, defaultValue)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(() => new Set(defaultExpanded))
  const [loaded, setLoaded] = useState<ReadonlyMap<string, Loaded>>(new Map())
  const [last, setLast] = useState<Row | null>(null)
  const [query, setQuery] = useState('')
  /** What was opened or closed by hand during a search, which opens the way to what it finds. */
  const [folds, setFolds] = useState<ReadonlyMap<string, boolean>>(new Map())
  const asking = useRef(new Map<string, AbortController>())
  const typed = useRef({ text: '', at: 0 })
  const parts = useRef<HTMLDivElement>(null)

  const loads = loadChildren !== undefined
  const nodes = useMemo(() => readNodes(items, loaded, loads), [items, loaded, loads])
  const leaves = useMemo(() => chosenIn(nodes, held), [nodes, held])
  const checked = useMemo(() => checkedIn(nodes, new Set(leaves)), [nodes, leaves])
  const text = useMemo(() => {
    const ids = fewestIn(nodes, leaves)
    return ids.length > 0 || !required ? JSON.stringify(ids) : ''
  }, [nodes, leaves, required])
  const { input, changed } = useTell(text)

  const wanted = useDeferredValue(searchable ? query.trim().toLowerCase() : '')
  const found = useMemo(() => (wanted ? findNodes(nodes, wanted) : null), [nodes, wanted])
  const rows = useMemo(() => {
    const isOpen = (node: Node) =>
      found ? (folds.get(node.item.id) ?? found.way.has(node)) : expanded.has(node.item.id)
    return rowsOf(nodes, checked, isOpen, loaded, found?.shown)
  }, [nodes, checked, loaded, found, folds, expanded])

  const virtual = useVirtualRows({ items: rows, itemKey: keyOf, estimateHeight: ROW })
  const { places, list } = virtual
  const indexOf = (node: Node) => virtual.rows.indexOf(`item ${node.item.id}`)
  useMarks(() => list.current, wanted)

  // What was closed around it, or is gone, leaves its place to what it was in.
  let at = last ? virtual.rows.indexOf(last.key) : -1
  for (let up = last?.node ?? null; at < 0 && up; up = up.parent) at = indexOf(up)
  const active = rows[Math.max(0, at)]
  // Scrolled away it is not on the page, and Tab would skip the tree.
  const tabStop = [active, rows[virtual.first()], ...places.map(({ item }) => item)].find(
    (row) => row && row.kind !== 'loading' && places.some(({ item }) => item === row),
  )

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
    for (const { kind, node } of rows) {
      if (kind === 'loading' && !asking.current.has(node.item.id)) void ask(node.item)
    }
  }, [rows])
  useEffect(() => {
    const running = asking.current
    return () => {
      for (const controller of running.values()) controller.abort()
      running.clear()
    }
  }, [])

  const search = (next: string) => {
    setQuery(next)
    setFolds(new Map())
  }
  useReset(parts, () => search(''))

  const toggle = (opened: readonly Row[], open: boolean) => {
    if (found) {
      setFolds(
        (now) => new Map([...now, ...opened.map((row) => [row.node.item.id, open] as const)]),
      )
      return
    }
    setExpanded((now) => {
      const next = new Set(now)
      for (const { node } of opened) {
        if (open) next.add(node.item.id)
        else next.delete(node.item.id)
      }
      return next
    })
  }
  const act = ({ node, kind }: Row) => {
    if (kind === 'failed') {
      // The row this was pressed on goes away, so the item it belongs to takes the focus.
      virtual.focus(indexOf(node))
      setLoaded((now) => new Map([...now].filter(([id]) => id !== node.item.id)))
      return
    }
    const free = disabled ? [] : freeLeaves(node, found?.shown)
    if (free.length === 0) return
    const next = new Set(leaves)
    const clears = free.every((id) => next.has(id))
    for (const id of free) {
      if (clears) next.delete(id)
      else next.add(id)
    }
    const list = chosenIn(nodes, [...next])
    changed()
    setHeld(list)
    onValueChange?.(list)
  }

  const rowOf = (target: EventTarget) => {
    const element = target instanceof Element ? target.closest('[role="treeitem"]') : null
    return rows[virtual.rows.indexOf(element?.getAttribute('data-key') ?? '')]
  }
  const press = (event: MouseEvent) => {
    const row = rowOf(event.target)
    if (!row) return
    const onToggle = event.target instanceof Element && event.target.closest('.dz-tree-toggle')
    if (onToggle && row.open !== undefined) toggle([row], !row.open)
    else act(row)
  }

  const jump = (key: string, from: number) => {
    const now = Date.now()
    const { text: before, at: then } = typed.current
    const word = (now - then < TYPING_PAUSE ? before : '') + key.toLocaleLowerCase()
    typed.current = { text: word, at: now }
    // The same letter again means the next item that starts with it.
    const repeated = [...word].every((letter) => letter === word[0])
    const start = repeated ? from + 1 : from
    const begins = (row: Row) =>
      row.kind === 'item' &&
      row.node.item.label.toLocaleLowerCase().startsWith(repeated ? (word[0] ?? '') : word)
    const next = rows.findIndex((row, i) => i >= start && begins(row))
    virtual.focus(next >= 0 ? next : rows.findIndex(begins))
  }

  const keyDown = (event: KeyboardEvent) => {
    const row = rowOf(event.target)
    if (!row || event.ctrlKey || event.metaKey || event.altKey) return
    const index = virtual.rows.indexOf(row.key)
    const move = (from: number, step: 1 | -1) => {
      let to = from
      while (rows[to]?.kind === 'loading') to += step
      if (rows[to]) virtual.focus(to)
    }
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
    const inward = rtl ? 'ArrowLeft' : 'ArrowRight'
    const outward = rtl ? 'ArrowRight' : 'ArrowLeft'
    if (event.key === 'ArrowDown') move(index + 1, 1)
    else if (event.key === 'ArrowUp') move(index - 1, -1)
    else if (event.key === 'Home') move(0, 1)
    else if (event.key === 'End') move(rows.length - 1, -1)
    else if (event.key === inward) {
      if (row.open === false) toggle([row], true)
      else if (row.open && rows[index + 1]?.kind !== 'loading') move(index + 1, 1)
    } else if (event.key === outward) {
      const parent = row.kind === 'item' ? row.node.parent : row.node
      if (row.open) toggle([row], false)
      else if (parent) virtual.focus(indexOf(parent))
    } else if (event.key === '*') {
      toggle(
        rows.filter(
          (other) =>
            other.kind === 'item' && other.node.parent === row.node.parent && other.open === false,
        ),
        true,
      )
    } else if (event.key === ' ' || event.key === 'Enter') act(row)
    else if (event.key.length === 1) jump(event.key, index)
    else return
    event.preventDefault()
  }

  const searchKeys = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown' && active) virtual.focus(rows.indexOf(tabStop ?? active))
    // It would send the form around it.
    else if (event.key !== 'Enter' && !(event.key === 'Escape' && query)) return
    if (event.key === 'Escape') {
      search('')
      // Not also the dialog around it.
      event.stopPropagation()
    }
    event.preventDefault()
  }

  const id = useId()
  const labelId = `${id}label`
  const chosenId = `${id}chosen`
  const messagesId = `${id}messages`
  const message = disabled ? undefined : error || undefined

  const hidden = found
    ? leaves.filter((one) => {
        const node = nodes.byId.get(one)
        return !node || !found.shown.has(node)
      }).length
    : 0
  const news = () => {
    const waiting = rows.find(({ kind }) => kind === 'loading')
    if (waiting) return words.loadingIn(waiting.node.item.label)
    const broken = rows.find(({ kind }) => kind === 'failed')
    return broken ? words.failedIn(broken.node.item.label) : null
  }

  return (
    <Base.Root
      ref={ref}
      className={className ? `dz-field dz-tree-picker ${className}` : 'dz-field dz-tree-picker'}
      disabled={disabled}
      invalid={Boolean(message)}
    >
      <Head required={required} requiredLabel={requiredLabel}>
        <span id={labelId} className="dz-field-label">
          {label}
        </span>
      </Head>
      <div {...rest} ref={parts} className="dz-tree-picker-parts">
        {/* First, because a form goes to the first of these in a field. The search has one too. */}
        <HeldInput
          ref={input}
          name={name}
          form={form}
          disabled={disabled}
          required={required}
          value={text}
          onFocus={() => {
            if (tabStop) virtual.focus(rows.indexOf(tabStop))
          }}
        />
        {searchable && nodes.all.length > 0 ? (
          <Field
            className="dz-tree-picker-search"
            type="search"
            label={words.search}
            value={query}
            onValueChange={search}
            onKeyDown={searchKeys}
            placeholder={words.search}
            autoComplete="off"
            spellCheck={false}
          />
        ) : null}
        {/* The class is how `useVirtualRows` finds what scrolls. A `ScrollArea` would be a second stop for Tab. */}
        <div
          className="dz-scroll-viewport dz-tree-picker-view"
          style={{ maxHeight: height }}
          tabIndex={-1}
        >
          <div
            ref={(element) => {
              list.current = element
            }}
            role="tree"
            className="dz-tree-picker-tree"
            aria-labelledby={labelId}
            aria-describedby={joined(chosenId, (description || message) && messagesId)}
            aria-required={required || undefined}
            aria-invalid={message ? true : undefined}
            aria-disabled={disabled || undefined}
            data-placed={live || undefined}
            style={live ? { height: virtual.rows.total } : undefined}
            onClick={press}
            onKeyDown={keyDown}
            onFocus={(event) => {
              virtual.onFocus(event)
              setLast(rowOf(event.target) ?? null)
            }}
            onBlur={virtual.onBlur}
          >
            {places.map(({ item: row, index }) => (
              <Line
                key={row.key}
                row={row}
                tabbable={row === tabStop}
                locked={disabled || row.node.fixed}
                text={
                  row.kind === 'item'
                    ? row.node.item.label
                    : row.kind === 'failed'
                      ? words.failed
                      : words.loading
                }
                top={live ? virtual.topOf(index) : undefined}
              />
            ))}
          </div>
        </div>
        {nodes.all.length === 0 ? <p className="dz-tree-picker-note">{words.empty}</p> : null}
      </div>
      <Wire
        className="dz-field-wire"
        signal={message ? 'strained' : leaves.length > 0 ? 'lit' : 'idle'}
        options={WIRE}
      />
      <div className="dz-tree-picker-note dz-tree-picker-counts">
        <span id={chosenId}>
          {leaves.length > 0 ? words.chosen(count.format(leaves.length)) : words.noneChosen}
          {hidden > 0 ? `, ${words.hidden(count.format(hidden))}` : null}
        </span>
        <span role="status">
          {found ? (
            <>
              {found.count > 0
                ? words.found(count.format(found.count), found.count === 1)
                : words.notFound}
              {nodes.all.some(({ unknown }) => unknown) ? `. ${words.notSearched}` : null}
            </>
          ) : null}
        </span>
        <span role="status" className="dz-hidden">
          {news()}
        </span>
      </div>
      <div id={messagesId}>
        <Messages description={description} message={message} />
      </div>
    </Base.Root>
  )
}
