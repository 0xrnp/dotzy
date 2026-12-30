import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { Field } from '../field'
import { type Filter, type FilterField, matchesFilter } from '../filter-builder/filter'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Menu, type MenuEntry } from '../menu'
import { Popover } from '../popover'
import { Table, type TableColumn, type TableProps, type TableSort } from '../table'
import { cellContent, sortRows } from '../table/table'
import { askedBy } from './asked'
import { type DataTableLabels, labelsIn } from './labels'
import './data-table.css'

export type RowKey = string | number

/**
 * The chosen rows. `all` is everything that matches the search and the filter, including pages that
 * were never loaded. It only happens when a server does the paging, and a new search or filter ends it.
 */
export type DataTableSelected = readonly RowKey[] | 'all'

export interface DataTableColumn<Row> extends TableColumn<Row> {
  /** Text for the search to look in. Left out, it is the sorted value or the field itself. */
  searchBy?: ((row: Row) => string) | undefined
  /** `false` keeps it out of the list of columns to hide. The first column is never in it. */
  hideable?: boolean | undefined
}

export interface DataTableQuery {
  /** Counts from 1. */
  page: number
  pageSize: number
  search: string
  sort: TableSort | null
  /** Only there when the table has one. */
  filter?: Filter | undefined
}

export interface DataTableBulkAction {
  label: string
  /** Return a promise to show progress. `query` says what `all` means. */
  run: (selected: DataTableSelected, query: DataTableQuery) => unknown
  busyLabel?: string | undefined
}

export interface DataTableProps<Row>
  extends Omit<TableProps<Row>, 'columns' | 'presorted' | 'detailLabel'> {
  /** The first column without `control` names its row. */
  columns: readonly DataTableColumn<NoInfer<Row>>[]
  /** Adds a checkbox to every row. A choice survives sorting, searching and paging. */
  selectable?: boolean | undefined
  /** The chosen rows, when the page keeps them. */
  selected?: DataTableSelected | undefined
  defaultSelected?: DataTableSelected | undefined
  onSelectedChange?: ((selected: DataTableSelected) => void) | undefined
  /** What can be done with all chosen rows. */
  bulkActions?: readonly DataTableBulkAction[] | undefined
  /** Adds a search field. */
  searchable?: boolean | undefined
  /**
   * Leaves out the rows that do not match, for example the value of a `FilterBuilder` above the
   * table. When a server pages, `onQueryChange` is called with it instead.
   */
  filter?: Filter | null | undefined
  /** The same `fields` as those of the `FilterBuilder`, so that both read the rules alike. */
  filterFields?: readonly FilterField[] | undefined
  /** Lets people hide columns. */
  hideable?: boolean | undefined
  /** Keys of the hidden columns, when the page keeps them. */
  hiddenColumns?: readonly string[] | undefined
  defaultHiddenColumns?: readonly string[] | undefined
  onHiddenColumnsChange?: ((keys: readonly string[]) => void) | undefined
  /** Splits the rows into pages of this many. */
  pageSize?: number | undefined
  /** The page shown, from 1, when the page keeps it. */
  page?: number | undefined
  defaultPage?: number | undefined
  /**
   * How many rows there are in all. Give it when a server pages, and `rows` is then one page,
   * already searched, filtered and sorted.
   */
  rowCount?: number | undefined
  /** Called for a new page, sort, search or filter. The last two wait until typing pauses. */
  onQueryChange?: ((query: DataTableQuery) => void) | undefined
  /** Items for the menu at the end of a row. */
  rowActions?: ((row: NoInfer<Row>) => readonly MenuEntry[]) | undefined
  /** Names a row for its checkbox, menu and details. Left out, it is the text of the first column. */
  rowLabel?: ((row: NoInfer<Row>) => string) | undefined
  labels?: Partial<DataTableLabels> | undefined
}

const TYPING_PAUSE = 250

interface CheckProps extends ComponentPropsWithoutRef<'input'> {
  mixed?: boolean
}

/** With children it has a visible label. Without, give it `aria-label`. */
function Check({ mixed = false, children, ...rest }: CheckProps) {
  const id = useId()
  const input = (
    <input
      {...rest}
      id={id}
      ref={(element) => {
        if (element) element.indeterminate = mixed
      }}
      type="checkbox"
      className="dz-data-table-check"
    />
  )
  if (!children) return input
  return (
    <label htmlFor={id} className="dz-data-table-choice">
      {input}
      {children}
    </label>
  )
}

function textOf<Row>(column: DataTableColumn<Row>, row: Row): string {
  if (column.searchBy) return column.searchBy(row)
  const value = column.sortBy
    ? column.sortBy(row)
    : cellContent({ key: column.key, header: '' }, row)
  return typeof value === 'string' || typeof value === 'number' ? String(value) : ''
}

export function DataTable<Row>({
  className,
  columns,
  rows,
  rowKey,
  selectable = false,
  selected: controlledSelected,
  defaultSelected = [],
  onSelectedChange,
  bulkActions = [],
  searchable = false,
  filter,
  filterFields,
  hideable = false,
  hiddenColumns: controlledHidden,
  defaultHiddenColumns = [],
  onHiddenColumnsChange,
  pageSize: askedSize,
  page: controlledPage,
  defaultPage = 1,
  rowCount,
  onQueryChange,
  rowActions,
  rowLabel,
  labels,
  sort: controlledSort,
  defaultSort = null,
  onSortChange,
  emptyText,
  ...rest
}: DataTableProps<Row>) {
  const locale = useLocale()
  const text = { ...labelsIn(locale), ...labels }
  const [ownSelected, setOwnSelected] = useState(defaultSelected)
  const [ownHidden, setOwnHidden] = useState(defaultHiddenColumns)
  const [ownPage, setOwnPage] = useState(defaultPage)
  const [ownSort, setOwnSort] = useState(defaultSort)
  const [search, setSearch] = useState('')
  /** Set while a new search or filter waits to be asked for. */
  const typing = useRef<ReturnType<typeof setTimeout>>(undefined)
  const root = useRef<HTMLDivElement>(null)
  const bulk = useRef<HTMLDivElement>(null)

  const selected = controlledSelected ?? ownSelected
  const hidden = controlledHidden ?? ownHidden
  const sort = controlledSort === undefined ? ownSort : controlledSort
  const byServer = rowCount !== undefined
  const asked = useMemo(() => askedBy(filter, filterFields), [filter, filterFields])
  const narrowed = search !== '' || asked !== ''

  const matching = useMemo(() => {
    if (byServer) return rows
    const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean)
    const left = asked ? rows.filter((row) => matchesFilter(row, filter, filterFields)) : rows
    const found = words.length
      ? left.filter((row) => {
          const all = columns
            .map((column) => textOf(column, row))
            .join('\n')
            .toLocaleLowerCase()
          return words.every((word) => all.includes(word))
        })
      : left
    return sortRows(found, columns, sort, locale)
  }, [byServer, rows, columns, search, asked, filter, filterFields, sort, locale])

  const total = rowCount ?? matching.length
  const pageSize = askedSize ?? Math.max(1, total)
  const pages = Math.max(1, Math.ceil(total / pageSize))
  // Rows may have been deleted since, so the page asked for may be past the end.
  const page = Math.min(pages, Math.max(1, controlledPage ?? ownPage))
  const start = (page - 1) * pageSize
  const shown = byServer ? rows : matching.slice(start, start + pageSize)
  const query: DataTableQuery = { page, pageSize, search, sort, ...(filter ? { filter } : {}) }

  const chosen = useMemo(() => new Set(selected === 'all' ? [] : selected), [selected])
  const isChosen = (key: RowKey) => selected === 'all' || chosen.has(key)
  const pageKeys = shown.map(rowKey)
  const onPage = pageKeys.filter(isChosen).length
  const count =
    selected === 'all'
      ? total
      : byServer
        ? chosen.size
        : rows.reduce((sum, row) => sum + Number(chosen.has(rowKey(row))), 0)
  const wholePage = pageKeys.length > 0 && onPage === pageKeys.length

  const choose = (next: DataTableSelected) => {
    setOwnSelected(next)
    onSelectedChange?.(next)
  }
  const chooseRow = (key: RowKey, on: boolean) => {
    if (on) choose([...chosen, key])
    // Everything but one cannot be said in keys that were never loaded, so this page stays.
    else choose((selected === 'all' ? pageKeys : [...chosen]).filter((other) => other !== key))
  }
  const choosePage = () => {
    if (selected === 'all') choose([])
    else if (wholePage) choose([...chosen].filter((key) => !pageKeys.includes(key)))
    else choose([...new Set([...chosen, ...pageKeys])])
  }

  const latest = useRef({ query, onQueryChange })
  latest.current = { query, onQueryChange }
  const ask = (change: Partial<DataTableQuery>) => {
    // What waits goes along. Sent later by itself, it would not know of this change.
    const first = typing.current === undefined ? {} : { page: 1 }
    clearTimeout(typing.current)
    typing.current = undefined
    const { query, onQueryChange } = latest.current
    onQueryChange?.({ ...query, ...first, ...change })
  }
  const goTo = (next: number) => {
    // Whoever keeps the page has not heard yet that a new search or filter starts at the first.
    const old = typing.current !== undefined && controlledPage !== undefined && page > 1
    setOwnPage(next)
    ask({ page: old ? 1 : next })
  }
  /** Other rows match now. */
  const restart = () => {
    setOwnPage(1)
    if (selected === 'all') choose([])
    clearTimeout(typing.current)
    typing.current = setTimeout(() => ask({}), TYPING_PAUSE)
  }
  const find = (next: string) => {
    setSearch(next)
    restart()
  }
  const before = useRef(asked)
  // Before it is painted, or the old page would be seen for a moment.
  useLayoutEffect(() => {
    if (before.current === asked) return
    before.current = asked
    restart()
  })
  useEffect(() => () => clearTimeout(typing.current), [])

  // The bar goes away with the last chosen row. Focus in it would be lost to the page.
  useLayoutEffect(() => {
    if (count > 0 || !bulk.current?.contains(document.activeElement)) return
    root.current?.querySelector<HTMLElement>('thead .dz-data-table-check')?.focus()
  }, [count])

  const naming = columns.find((column) => !column.control)
  const nameOf = (row: Row) =>
    rowLabel?.(row) ?? ((naming && textOf(naming, row)) || String(rowKey(row)))
  const visible = columns.filter((column) => column === naming || !hidden.includes(column.key))

  const all: TableColumn<Row>[] = [
    ...(selectable
      ? [
          {
            key: 'dz-data-table-select',
            control: true,
            header: (
              <Check
                aria-label={text.selectPage(pageKeys.length, pages > 1)}
                checked={wholePage}
                mixed={onPage > 0 && !wholePage}
                disabled={pageKeys.length === 0}
                onChange={choosePage}
              />
            ),
            cell: (row: Row) => (
              <Check
                aria-label={text.selectRow(nameOf(row))}
                checked={isChosen(rowKey(row))}
                onChange={(event) => chooseRow(rowKey(row), event.currentTarget.checked)}
              />
            ),
          },
        ]
      : []),
    ...visible,
    ...(rowActions
      ? [
          {
            key: 'dz-data-table-actions',
            control: true,
            align: 'end' as const,
            header: <span className="dz-hidden">{text.actions}</span>,
            cell: (row: Row) => (
              <Menu
                align="end"
                items={rowActions(row)}
                trigger={
                  <button
                    type="button"
                    className="dz-data-table-more"
                    aria-label={text.rowActions(nameOf(row))}
                  >
                    <Icon name="more" />
                  </button>
                }
              />
            ),
          },
        ]
      : []),
  ]

  const showsBar = selectable || searchable || filter !== undefined || filterFields !== undefined
  // Without any rows it is not the filter that leaves them out.
  const filteredOut = asked !== '' && (byServer || rows.length > 0)
  return (
    <div
      ref={root}
      className={className ? `dz-data-table ${className}` : 'dz-data-table'}
      // Keeps the pages the same height, so the buttons under them do not move on the last one.
      style={{ '--dz-data-table-rows': pages > 1 ? pageSize : 0 } as CSSProperties}
    >
      {searchable || hideable ? (
        <div className="dz-data-table-tools">
          {searchable ? (
            <Field type="search" label={text.search} value={search} onValueChange={find} />
          ) : null}
          {hideable ? (
            <Popover
              align="end"
              title={text.columns}
              trigger={<Button variant="quiet">{text.columns}</Button>}
            >
              <div className="dz-data-table-columns">
                {columns
                  .filter((column) => column !== naming && column.hideable !== false)
                  .map((column) => (
                    <Check
                      key={column.key}
                      checked={!hidden.includes(column.key)}
                      onChange={(event) => {
                        const others = hidden.filter((key) => key !== column.key)
                        const next = event.currentTarget.checked ? others : [...others, column.key]
                        setOwnHidden(next)
                        onHiddenColumnsChange?.(next)
                      }}
                    >
                      {column.header}
                    </Check>
                  ))}
              </div>
            </Popover>
          ) : null}
        </div>
      ) : null}

      {showsBar ? (
        <div className="dz-data-table-bar">
          <span role="status">
            {count > 0 ? text.selected(count, count - onPage) : text.rows(total, narrowed)}
          </span>
          {selectable ? (
            // Always takes its place, so the table does not move when a row is chosen.
            <div ref={bulk} className="dz-data-table-bulk" inert={count === 0}>
              {wholePage && selected !== 'all' && total > count ? (
                <Button
                  variant="quiet"
                  onClick={() => choose(byServer ? 'all' : matching.map(rowKey))}
                >
                  {text.selectAll(total, narrowed)}
                </Button>
              ) : null}
              <Button variant="quiet" onClick={() => choose([])}>
                {text.clearSelection}
              </Button>
              {bulkActions.map((action) => (
                <Button
                  key={action.label}
                  variant="quiet"
                  busyLabel={action.busyLabel}
                  run={async () => action.run(selected, query)}
                >
                  {action.label}
                </Button>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <Table
        {...rest}
        columns={all}
        rows={shown}
        rowKey={rowKey}
        detailLabel={(row) => text.detail?.(nameOf(row)) ?? nameOf(row)}
        presorted
        sort={sort}
        onSortChange={(next) => {
          setOwnSort(next)
          onSortChange?.(next)
          ask({ sort: next })
        }}
        emptyText={
          search ? (
            <>
              {text.noMatch(search)}
              <Button variant="quiet" onClick={() => find('')}>
                {text.clearSearch}
              </Button>
            </>
          ) : filteredOut ? (
            text.noneLeft
          ) : (
            emptyText
          )
        }
      />

      {askedSize !== undefined && total > 0 ? (
        <nav className="dz-data-table-pages" aria-label={text.pages}>
          <span role="status">
            {text.range(start + 1, Math.min(total, start + pageSize), total)}
          </span>
          {(
            [
              { label: text.previous, sign: 'arrow-left', to: page - 1 },
              { label: text.next, sign: 'arrow-right', to: page + 1 },
            ] as const
          ).map(({ label, sign, to }) => {
            const off = to < 1 || to > pages
            return (
              // Not `disabled`, which would drop the focus of someone who presses it to the end.
              <button
                key={sign}
                type="button"
                aria-label={label}
                aria-disabled={off || undefined}
                onClick={() => {
                  if (!off) goTo(to)
                }}
              >
                <Icon name={sign} />
              </button>
            )
          })}
        </nav>
      ) : null}
    </div>
  )
}
