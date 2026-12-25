import {
  type ClipboardEvent,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { ScrollArea } from '../scroll-area'
import { FindBar, type FindLabels, findLabels } from '../virtual-list/find'
import { useMarks } from '../virtual-list/marks'
import { useVirtualRows } from '../virtual-list/use-virtual-rows'
import {
  endsOf,
  findNodes,
  isLong,
  type JsonNode,
  type JsonPath,
  LONG,
  opens,
  pathOf,
  previewOf,
  textOf,
  visibleNodes,
  writePath,
  writeValue,
} from './nodes'
import './json-view.css'

export interface JsonViewLabels extends FindLabels {
  /** Beside an object, an array and a range. */
  size: (count: number, kind: 'object' | 'array') => string
  /** After a long text that is cut. */
  more: (characters: number) => string
  /** In the place of an object that contains itself. */
  circle: string
  foldAll: string
  unfoldAll: string
  copyPath: string
  copyValue: string
  copied: string
  copyFailed: string
}

export interface JsonViewProps
  extends Omit<
    ComponentPropsWithoutRef<'div'>,
    'children' | 'defaultValue' | 'aria-label' | 'onCopy'
  > {
  /** Names the tree for assistive technology. */
  label: string
  /** Any value that can be written as JSON. Hand over a new one when something in it changes. */
  value: unknown
  /** How many levels are open at first. 1 opens the outermost. */
  depth?: number | undefined
  /** It is as high as its rows, up to this. A number is in pixels. */
  height?: number | string | undefined
  /** Shows a field to find names and values, also in what is closed. */
  searchable?: boolean | undefined
  /** Writes the path that is shown and copied. */
  formatPath?: ((path: JsonPath) => string) | undefined
  labels?: Partial<JsonViewLabels> | undefined
}

const ROW = 28

const labelsIn = (locale: string | undefined): JsonViewLabels => ({
  ...findLabels(locale),
  size: (count, kind) =>
    `${count.toLocaleString(locale)} ${kind === 'array' ? 'item' : 'key'}${count === 1 ? '' : 's'}`,
  more: (characters) => `${characters.toLocaleString(locale)} more characters`,
  circle: 'the same object again',
  foldAll: 'Fold all',
  unfoldAll: 'Unfold all',
  copyPath: 'Copy path',
  copyValue: 'Copy value',
  copied: 'Copied',
  copyFailed: 'Could not copy',
})

interface RowProps {
  node: JsonNode
  open: boolean | undefined
  active: boolean
  /** Tab leads to it. */
  tabStop: boolean
  found: boolean
  top: number | undefined
  words: JsonViewLabels
}

const COLOURS: Partial<Record<JsonNode['kind'], string>> = {
  string: 'string',
  number: 'number',
  boolean: 'keyword',
  null: 'keyword',
}

function Value({ node, open, words }: Pick<RowProps, 'node' | 'open' | 'words'>) {
  const { kind, value, size } = node
  if (kind === 'range') return null
  if (kind === 'object' || kind === 'array') {
    const [start, end] = kind === 'array' ? '[]' : '{}'
    return (
      <span className="dw-json-quiet">
        {open || size === 0 ? null : `${start} ${previewOf(node)} ${end} `}
        <span data-unmarked>{words.size(size, kind)}</span>
      </span>
    )
  }
  if (kind === 'circle') return <span className="dw-json-quiet">{words.circle}</span>
  const text = textOf(node)
  const cut = isLong(node) && !open
  return (
    <>
      <span data-kind={COLOURS[kind]}>{cut ? `${text.slice(0, LONG)}…` : text}</span>
      {cut ? (
        <span className="dw-json-quiet" data-unmarked>
          {' '}
          {words.more(String(value).length - LONG)}
        </span>
      ) : null}
    </>
  )
}

// Events are handled by the tree, so moving through it renders two rows and not all of them.
const Row = memo(
  function Row({ node, open, active, tabStop, found, top, words }: RowProps) {
    const { id, kind, name, level, position, siblings } = node
    const [first, last] = kind === 'range' ? endsOf(node) : []
    return (
      <div
        role="treeitem"
        className="dw-json-row"
        data-key={id}
        data-found={found || undefined}
        tabIndex={tabStop ? 0 : -1}
        aria-level={level}
        aria-posinset={position}
        aria-setsize={siblings}
        aria-expanded={open}
        aria-selected={active}
        style={{ top, '--dw-json-level': level - 1 } as CSSProperties}
      >
        <span className="dw-json-rails" aria-hidden="true" />
        <span className="dw-json-toggle" data-open={open} aria-hidden="true">
          {open === undefined ? null : <Icon name="right" />}
        </span>
        <span className="dw-json-text">
          {name === null ? null : (
            <>
              <span className="dw-json-name" data-index={typeof name === 'number' || undefined}>
                {name}
              </span>
              <span className="dw-json-quiet">: </span>
            </>
          )}
          {kind === 'range' ? (
            <span className="dw-json-quiet" data-unmarked>{`${first} … ${last}`}</span>
          ) : (
            <Value node={node} open={open} words={words} />
          )}
        </span>
      </div>
    )
  },
  (a, b) =>
    a.open === b.open &&
    a.active === b.active &&
    a.tabStop === b.tabStop &&
    a.found === b.found &&
    a.top === b.top &&
    a.words === b.words &&
    a.node.id === b.node.id &&
    a.node.value === b.node.value &&
    a.node.size === b.node.size &&
    a.node.level === b.node.level &&
    a.node.siblings === b.node.siblings,
)

/** What is open: some levels, and what the reader opened or closed since. */
interface Folds {
  levels: number
  touched: ReadonlyMap<string, boolean>
  /** The way to what was found last. Another find closes it again. */
  way: ReadonlySet<string>
}

const openIn =
  ({ levels, touched, way }: Folds) =>
  (node: JsonNode): boolean =>
    opens(node) &&
    (way.has(node.id) ||
      (touched.get(node.id) ?? (node.size > 0 && node.kind !== 'range' && node.level <= levels)))

const folded = (levels: number): Folds => ({ levels, touched: new Map(), way: new Set() })

/** JSON as a tree to fold, search and copy from. */
export function JsonView({
  label,
  value,
  depth = 1,
  height = 420,
  searchable = true,
  formatPath = writePath,
  labels,
  className,
  ...rest
}: JsonViewProps) {
  const live = useLive()
  const locale = useLocale()
  const words = useMemo(() => ({ ...labelsIn(locale), ...labels }), [locale, labels])
  const [folds, setFolds] = useState(() => folded(depth))
  const [last, setLast] = useState<JsonNode | null>(null)
  const [query, setQuery] = useState('')
  const [chosen, setChosen] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)

  const isOpen = useMemo(() => openIn(folds), [folds])
  const nodes = useMemo(() => visibleNodes(value, isOpen), [value, isOpen])
  const virtual = useVirtualRows({ items: nodes, itemKey: idOf, estimateHeight: ROW })
  const { rows, places, list } = virtual

  // What was closed around it, or is gone, leaves its place to what it was in.
  let at = last
  while (at && rows.indexOf(at.id) < 0) at = at.parent
  const active = nodes[at ? rows.indexOf(at.id) : 0]
  // Scrolled away it is not on the page, and Tab would skip the tree.
  const inView = nodes[virtual.first()]
  const tabStop = [active, inView].find((node) => places.some(({ item }) => item === node))

  const wanted = useDeferredValue(searchable ? query.trim().toLowerCase() : '')
  const found = useMemo(() => (wanted ? findNodes(value, wanted) : []), [value, wanted])
  const chosenAt = found.findIndex(({ id }) => id === chosen)
  useMarks(() => list.current, wanted)

  const toShow = useRef<string | null>(null)
  const go = (node: JsonNode | undefined) => {
    setChosen(node?.id ?? null)
    if (!node) return
    const way = new Set<string>()
    for (let up = node.parent; up; up = up.parent) way.add(up.id)
    // Further on in a long text than what can be seen of it.
    if (isLong(node) && !textOf(node).slice(0, LONG).toLowerCase().includes(wanted))
      way.add(node.id)
    setFolds((now) => ({ ...now, way }))
    setLast(node)
    toShow.current = node.id
  }
  const latest = useRef({ go, first: found[0] })
  latest.current = { go, first: found[0] }
  // Another text is looked for, so the first place with it is shown.
  useEffect(() => {
    if (wanted) latest.current.go(latest.current.first)
    else setChosen(null)
  }, [wanted])
  useLayoutEffect(() => {
    const index = toShow.current === null ? -1 : rows.indexOf(toShow.current)
    if (index < 0) return
    toShow.current = null
    virtual.reveal(index)
  })

  const toggle = (node: JsonNode, open = !isOpen(node)) =>
    setFolds((now) => ({
      ...now,
      touched: new Map(now.touched).set(node.id, open),
      way: new Set([...now.way].filter((id) => id !== node.id)),
    }))
  const nodeOf = (target: EventTarget) => {
    const row = target instanceof Element ? target.closest('[role="treeitem"]') : null
    return nodes[rows.indexOf(row?.getAttribute('data-key') ?? '?')]
  }

  const press = (event: MouseEvent) => {
    const node = nodeOf(event.target)
    // Someone who marks a text does not want to fold it.
    if (!node || document.getSelection()?.isCollapsed === false) return
    if (opens(node)) toggle(node)
  }

  const keyDown = (event: KeyboardEvent) => {
    const node = nodeOf(event.target)
    if (!node || event.ctrlKey || event.metaKey || event.altKey) return
    const index = rows.indexOf(node.id)
    const open = isOpen(node)
    const move = (to: number) => {
      if (nodes[to]) virtual.focus(to)
    }
    if (event.key === 'ArrowDown') move(index + 1)
    else if (event.key === 'ArrowUp') move(index - 1)
    else if (event.key === 'Home') move(0)
    else if (event.key === 'End') move(nodes.length - 1)
    else if (event.key === 'ArrowRight') {
      if (!open && opens(node)) toggle(node, true)
      else if (node.size > 0) move(index + 1)
    } else if (event.key === 'ArrowLeft') {
      if (open) toggle(node, false)
      else if (node.parent) move(rows.indexOf(node.parent.id))
    } else if (event.key === 'Enter' || event.key === ' ') {
      if (opens(node)) toggle(node)
    } else return
    event.preventDefault()
  }

  const copy = (event: ClipboardEvent) => {
    const node = nodeOf(event.target)
    // A marked text is copied as it is.
    if (!node || document.getSelection()?.isCollapsed === false) return
    try {
      event.clipboardData.setData('text/plain', writeValue(node))
    } catch {
      // It goes round in a circle, so there is no JSON of it.
      return
    }
    event.preventDefault()
    setCopied(true)
  }

  const button = (text: string, write: () => string) => (
    <Button
      variant="quiet"
      size="small"
      doneLabel={words.copied}
      failedLabel={words.copyFailed}
      run={async () => navigator.clipboard.writeText(write())}
      // The button says that it failed. There is nothing more to do about it.
      onRunError={() => {}}
    >
      {text}
    </Button>
  )

  return (
    <div {...rest} className={className ? `dw-json ${className}` : 'dw-json'}>
      <div className="dw-json-tools">
        {searchable ? (
          <FindBar
            query={query}
            onQueryChange={setQuery}
            at={chosenAt}
            count={found.length}
            onMove={(step) => go(found.at((Math.max(chosenAt, 0) + step) % found.length))}
            labels={words}
          />
        ) : null}
        <Button
          variant="quiet"
          size="small"
          onClick={() => setFolds(folded(Number.POSITIVE_INFINITY))}
        >
          {words.unfoldAll}
        </Button>
        <Button variant="quiet" size="small" onClick={() => setFolds(folded(1))}>
          {words.foldAll}
        </Button>
      </div>
      <ScrollArea
        label={label}
        className="dw-json-area"
        style={{ maxHeight: height }}
        onKeyDown={virtual.onKeyDown}
      >
        <div
          ref={(element) => {
            list.current = element
          }}
          role="tree"
          aria-label={label}
          // JSON is written from left to right in every language.
          dir="ltr"
          className="dw-json-tree dw-syntax"
          data-placed={live || undefined}
          style={live ? { height: rows.total } : undefined}
          onClick={press}
          onKeyDown={keyDown}
          onCopy={copy}
          onFocus={(event) => {
            virtual.onFocus(event)
            setLast(nodeOf(event.target) ?? null)
            setCopied(false)
          }}
          onBlur={virtual.onBlur}
        >
          {places.map(({ item, index }) => (
            <Row
              key={item.id}
              node={item}
              open={opens(item) ? isOpen(item) : undefined}
              active={item === active}
              tabStop={item === tabStop}
              found={item.id === chosen}
              top={live ? virtual.topOf(index) : undefined}
              words={words}
            />
          ))}
        </div>
      </ScrollArea>
      {active ? (
        <div className="dw-json-foot">
          <code className="dw-json-path" dir="ltr">
            {formatPath(pathOf(active))}
          </code>
          {button(words.copyPath, () => formatPath(pathOf(active)))}
          {button(words.copyValue, () => writeValue(active))}
        </div>
      ) : null}
      <span role="status" className="dw-hidden">
        {copied ? words.copied : null}
      </span>
    </div>
  )
}

const idOf = ({ id }: JsonNode) => id
