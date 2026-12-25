import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type Ref,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import {
  Canvas,
  CanvasControls,
  type CanvasEnd,
  type CanvasHandle,
  type CanvasLink,
  CanvasMinimap,
  type CanvasPlace,
} from '../canvas'
import type { Tone } from '../engine/wire'
import { Field } from '../field'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { labelsIn, type SchemaMapLabels } from './labels'
import './schema-map.css'

export type SchemaKey = 'primary' | 'foreign' | 'unique'
export type SchemaKind = 'many-to-one' | 'one-to-one' | 'many-to-many'

export interface SchemaColumn {
  name: string
  type: string
  key?: SchemaKey | undefined
  nullable?: boolean | undefined
}

export interface SchemaTable {
  /** Has to be the only one of this name, so add the schema when there are several. */
  name: string
  columns: readonly SchemaColumn[]
  /** Tables of one group stand together. */
  group?: string | undefined
  /** A few words under the name, such as what one row is. */
  note?: string | undefined
  /** Its top left corner. A table without a place is given one. */
  x?: number | undefined
  y?: number | undefined
}

export interface SchemaRelation {
  /** The column that points. */
  from: readonly [table: string, column: string]
  /** The column it points at, usually a primary key. */
  to: readonly [table: string, column: string]
  /** Left out, it is one to one when the column that points is unique, and many to one otherwise. */
  kind?: SchemaKind | undefined
  /** `false` for one that is only known from names or queries. It is drawn with one strand. */
  enforced?: boolean | undefined
}

export interface SchemaMapProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'onSelect' | 'color'> {
  /** Names the map for assistive technology. */
  label: string
  /** The tables and their columns. */
  tables: readonly SchemaTable[]
  /** What refers to what. */
  relations: readonly SchemaRelation[]
  /** The table whose relations stay lit. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  /** Called with the name of the chosen table, or null for none. */
  onSelect?: ((table: string | null) => void) | undefined
  /** Names of the tables that show no columns. */
  collapsed?: readonly string[] | undefined
  defaultCollapsed?: readonly string[] | undefined
  onCollapsedChange?: ((tables: readonly string[]) => void) | undefined
  /** A longer table shows this many columns and a button for the others. Keys always show. */
  columnLimit?: number | undefined
  /** The colour of every relation: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** A colour for the tables of each group, by its name. */
  groupColors?: Readonly<Partial<Record<string, Tone>>> | undefined
  /** Called with the tables that were moved, so that you can save their places. */
  onTableMove?: ((places: readonly CanvasPlace[]) => void) | undefined
  labels?: Partial<SchemaMapLabels> | undefined
  /** The same as that of `Canvas`: `fit`, `zoomTo`, `reveal`, `arrange` and `nodes`. */
  ref?: Ref<CanvasHandle> | undefined
}

const NONE: readonly string[] = []
const fold = (text: string) => text.toLocaleLowerCase('en')

/** Lets a long name go on in the next line after `_` or `.`, and not in the middle of a word. */
const breakable = (name: string) => name.replace(/[_.]/g, '$&\u200b')

/** Letters in its longest word, which decides how large it can be written. */
const longest = (name: string) => Math.max(1, ...name.split(/(?<=[_.])/).map((word) => word.length))

/** A relation with everything that was left out of it. */
interface Known extends SchemaRelation {
  kind: SchemaKind
  enforced: boolean
  optional: boolean
}

function complete(tables: readonly SchemaTable[], relations: readonly SchemaRelation[]): Known[] {
  const columns = new Map(
    tables.map(({ name, columns }) => [name, new Map(columns.map((one) => [one.name, one]))]),
  )
  return relations.map(({ from, to, kind, enforced = true }) => {
    const column = columns.get(from[0])?.get(from[1])
    const isUnique = column?.key === 'unique' || column?.key === 'primary'
    return {
      from,
      to,
      kind: kind ?? (isUnique ? 'one-to-one' : 'many-to-one'),
      enforced,
      optional: column?.nullable ?? false,
    }
  })
}

const linksOf = (relations: readonly Known[]) =>
  relations.map(({ from, to, kind, enforced, optional }): CanvasLink => {
    const target: CanvasEnd = optional ? 'optional' : 'one'
    return {
      from: from[0],
      fromPort: from[1],
      to: to[0],
      toPort: to[1],
      kind: enforced ? 'strong' : 'loose',
      ends: {
        from: kind === 'one-to-one' ? 'optional' : 'any',
        to: kind === 'many-to-many' ? 'any' : target,
      },
    }
  })

/** The columns to show: the first ones, and every one that is a key or has a wire. */
function pick(columns: readonly SchemaColumn[], wired: ReadonlySet<string>, limit: number) {
  // Hiding a single one would take as much room as showing it.
  if (columns.length <= limit + 1) return columns
  const kept = columns.filter(({ name, key }) => key !== undefined || wired.has(name))
  const free = Math.max(0, limit - kept.length)
  const others = new Set(columns.filter((one) => !kept.includes(one)).slice(0, free))
  return columns.filter((one) => kept.includes(one) || others.has(one))
}

/** The tables of a database, and which column points at which. */
export function SchemaMap({
  label,
  tables,
  relations,
  selected: givenSelected,
  defaultSelected = null,
  onSelect,
  collapsed: givenCollapsed,
  defaultCollapsed = NONE,
  onCollapsedChange,
  columnLimit = 8,
  color,
  groupColors,
  onTableMove,
  labels,
  className,
  ref,
  ...rest
}: SchemaMapProps) {
  const text = { ...labelsIn(useLocale()), ...labels }
  const canvas = useRef<CanvasHandle>(null)
  const [ownSelected, setOwnSelected] = useState(defaultSelected)
  const [ownCollapsed, setOwnCollapsed] = useState(defaultCollapsed)
  const [long, setLong] = useState(NONE)
  const [search, setSearch] = useState('')
  const turn = useRef(0)
  const selected = givenSelected === undefined ? ownSelected : givenSelected
  const collapsed = givenCollapsed ?? ownCollapsed

  const known = useMemo(() => complete(tables, relations), [tables, relations])
  const links = useMemo(() => linksOf(known), [known])
  const about = useMemo(() => {
    const found = new Map(
      tables.map(({ name }) => [
        name,
        { wired: new Set<string>(), out: [] as Known[], back: [] as Known[] },
      ]),
    )
    for (const relation of known) {
      const [from, to] = [found.get(relation.from[0]), found.get(relation.to[0])]
      if (!from || !to) continue
      from.wired.add(relation.from[1])
      to.wired.add(relation.to[1])
      from.out.push(relation)
      to.back.push(relation)
    }
    return found
  }, [tables, known])
  const nodes = useMemo(
    () => tables.map((table) => ({ ...table, id: table.name, label: table.name })),
    [tables],
  )
  const groups = useMemo(
    () =>
      [...new Set(tables.flatMap(({ group }) => group ?? []))].map((name) => ({
        id: name,
        label: name,
        color: groupColors?.[name],
      })),
    [tables, groupColors],
  )

  const words = fold(search).split(/\s+/).filter(Boolean)
  const fits = (name: string) =>
    words.length > 0 && words.every((word) => fold(name).includes(word))
  const found = tables
    .filter(({ name, columns }) => fits(name) || columns.some((column) => fits(column.name)))
    // A table that is called so comes before one that only has such a column.
    .sort((a, b) => Number(fits(b.name)) - Number(fits(a.name)))
    .map(({ name }) => name)
  const searching = words.length > 0

  const collapse = (next: readonly string[]) => {
    setOwnCollapsed(next)
    onCollapsedChange?.(next)
  }
  const allCollapsed = tables.length > 0 && tables.every(({ name }) => collapsed.includes(name))

  useImperativeHandle(ref, () => ({
    fit: () => canvas.current?.fit(),
    zoomTo: (zoom) => canvas.current?.zoomTo(zoom),
    reveal: (table) => canvas.current?.reveal(table),
    arrange: () => canvas.current?.arrange(),
    nodes: () => canvas.current?.nodes() ?? [],
  }))

  return (
    <div {...rest} className={className ? `dw-schema ${className}` : 'dw-schema'}>
      <div className="dw-schema-tools">
        <Field
          type="search"
          label={text.search}
          value={search}
          onValueChange={(next) => {
            turn.current = 0
            setSearch(next)
          }}
          onKeyDown={(event) => {
            const next = found[turn.current % Math.max(1, found.length)]
            if (event.key !== 'Enter' || next === undefined) return
            event.preventDefault()
            turn.current++
            canvas.current?.reveal(next)
          }}
        />
        <Button
          variant="quiet"
          disabled={tables.length === 0}
          onClick={() => {
            collapse(allCollapsed ? [] : tables.map(({ name }) => name))
            canvas.current?.arrange()
          }}
        >
          {allCollapsed ? text.showColumns : text.namesOnly}
        </Button>
      </div>
      <p className="dw-schema-count" role="status">
        {text.tables(searching ? found.length : tables.length, relations.length, searching)}
      </p>
      <Canvas
        ref={canvas}
        className="dw-schema-canvas"
        label={label}
        nodes={nodes}
        links={links}
        groups={groups}
        direction="left"
        color={color}
        selected={selected === null ? NONE : [selected]}
        onSelect={(ids) => {
          const next = ids.at(-1) ?? null
          setOwnSelected(next)
          onSelect?.(next)
        }}
        highlighted={searching ? found : undefined}
        onNodeMove={onTableMove}
        labels={{ empty: text.empty, links: (all) => text.relations(all.length) }}
        renderNode={({ name, note, columns }, { current }) => {
          const { wired = new Set<string>(), out = [], back = [] } = about.get(name) ?? {}
          const isShut = collapsed.includes(name)
          const isLong = long.includes(name)
          const shown = isLong ? columns : pick(columns, wired, columnLimit)
          const rest = columns.length - shown.length
          const said = (words: readonly string[]) => words.filter(Boolean).join(', ')
          const target = ({ to, kind, enforced }: Known) =>
            said([text.refersTo(...to), text.kinds[kind], enforced ? '' : text.notEnforced])
          // Without its rows a table still says what it refers to.
          const rows = new Set(isShut ? [] : shown.map((one) => one.name))
          const others = [
            ...out
              .filter(({ from }) => !rows.has(from[1]))
              .map((relation) => `${relation.from[1]} ${target(relation)}`),
            ...back.map(({ from, kind }) => said([text.referredBy(...from), text.kinds[kind]])),
          ]
          const tabIndex = current ? 0 : -1
          return (
            <div
              className="dw-schema-table"
              data-name={breakable(name)}
              style={{ '--dw-letters': longest(name) } as CSSProperties}
            >
              <div className="dw-schema-head">
                <span className="dw-schema-name" aria-hidden="true">
                  <span>{name}</span>
                </span>
                <button
                  type="button"
                  className="dw-schema-toggle"
                  tabIndex={tabIndex}
                  aria-expanded={!isShut}
                  aria-label={isShut ? text.expand(name) : text.collapse(name)}
                  onClick={() =>
                    collapse(
                      isShut ? collapsed.filter((one) => one !== name) : [...collapsed, name],
                    )
                  }
                >
                  <Icon name={isShut ? 'down' : 'up'} />
                </button>
              </div>
              {note && !isShut ? <p className="dw-schema-note">{note}</p> : null}
              {isShut ? null : (
                <ul className="dw-schema-columns">
                  {shown.map(({ name: column, type, key, nullable }) => (
                    <li
                      key={column}
                      data-dw-port={column}
                      data-key={key}
                      data-found={fits(column) || undefined}
                    >
                      <span className="dw-schema-column">{column}</span>{' '}
                      <span className="dw-schema-type">
                        {type}
                        {nullable ? <span aria-hidden="true">?</span> : null}
                      </span>
                      <span className="dw-hidden">
                        {[
                          key ? text.keys[key] : '',
                          nullable ? text.nullable : '',
                          ...out.filter(({ from }) => from[1] === column).map(target),
                        ]
                          .filter(Boolean)
                          .map((word) => `, ${word}`)
                          .join('')}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {!isShut && (rest > 0 || isLong) ? (
                <button
                  type="button"
                  className="dw-schema-more"
                  tabIndex={tabIndex}
                  onClick={() =>
                    setLong(isLong ? long.filter((one) => one !== name) : [...long, name])
                  }
                >
                  {isLong ? text.fewer : text.more(rest)}
                </button>
              ) : null}
              {others.length > 0 ? (
                <ul className="dw-hidden">
                  {[...new Set(others)].map((words) => (
                    <li key={words}>{words}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          )
        }}
      >
        <CanvasControls />
        <CanvasMinimap />
      </Canvas>
    </div>
  )
}
