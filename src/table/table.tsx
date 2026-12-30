import {
  type ComponentPropsWithoutRef,
  Fragment,
  type ReactNode,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import { Detail, Opener } from './detail'
import { pinAt, usePinned } from './pinned'
import './table.css'

export interface TableColumn<Row> {
  /** Unique. Without `cell`, the row's field of this name is shown. */
  key: string
  header: ReactNode
  cell?: ((row: Row) => ReactNode) | undefined
  /** Makes the column sortable. Missing values go last. */
  sortBy?: ((row: Row) => string | number | null | undefined) | undefined
  align?: 'start' | 'end' | undefined
  /** Holds a control, such as a checkbox, so the next column names the row instead. */
  control?: boolean | undefined
}

export interface TableSort {
  key: string
  direction: 'ascending' | 'descending'
}

export interface TableProps<Row>
  extends Omit<ComponentPropsWithoutRef<'table'>, 'children' | 'className'> {
  className?: string | undefined
  /** Names the table, and is shown above it. */
  caption: ReactNode
  /** The first column without `control` names its row. */
  columns: readonly TableColumn<NoInfer<Row>>[]
  /** One object for each row. */
  rows: readonly Row[]
  /** What makes a row itself, such as its id. */
  rowKey: (row: NoInfer<Row>) => string | number
  /** The sorted column and its direction, when the page keeps it. Null is unsorted. */
  sort?: TableSort | null | undefined
  defaultSort?: TableSort | null | undefined
  onSortChange?: ((sort: TableSort) => void) | undefined
  /** The rows come in the order of `sort`, for example from a server, and are shown as they are. */
  presorted?: boolean | undefined
  /** What stands under a row once someone opens it, over the whole width. */
  renderDetail?: ((row: NoInfer<Row>) => ReactNode) | undefined
  /** Which rows have something to open. All of them, when left out. */
  hasDetail?: ((row: NoInfer<Row>) => boolean) | undefined
  /** Keys of the open rows, when the page keeps them. */
  expanded?: readonly (string | number)[] | undefined
  defaultExpanded?: readonly (string | number)[] | undefined
  onExpandedChange?: ((keys: readonly (string | number)[]) => void) | undefined
  /** Names the button that opens a row. */
  detailLabel?: ((row: NoInfer<Row>) => string) | undefined
  /** Keeps the column that names the row, and any before it, in place while the table scrolls sideways. */
  pinned?: boolean | undefined
  loading?: boolean | undefined
  /** What went wrong. Replaces the rows. */
  error?: ReactNode
  onRetry?: (() => void) | undefined
  emptyText?: ReactNode
  loadingText?: ReactNode
  errorTitle?: ReactNode
  retryLabel?: ReactNode
}

const BUSY = { strands: 1, taper: false, every: 60 } as const
const BROKEN = { taper: false, sag: 6 } as const

type SortValue = string | number | null | undefined
const missing = (value: SortValue) => value === null || value === undefined || Number.isNaN(value)

export function sortRows<Row>(
  rows: readonly Row[],
  columns: readonly TableColumn<Row>[],
  sort: TableSort | null,
  locale: string | undefined,
) {
  const by = columns.find((column) => column.key === sort?.key)?.sortBy
  if (!sort || !by) return rows
  const sign = sort.direction === 'ascending' ? 1 : -1
  const collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' })
  return [...rows].sort((a, b) => {
    const x = by(a)
    const y = by(b)
    if (missing(x) || missing(y)) return Number(missing(x)) - Number(missing(y))
    if (typeof x === 'number' && typeof y === 'number') return sign * (x - y)
    return sign * collator.compare(String(x), String(y))
  })
}

export function cellContent<Row>(column: TableColumn<Row>, row: Row): ReactNode {
  if (column.cell) return column.cell(row)
  const value: unknown =
    typeof row === 'object' && row !== null ? Reflect.get(row, column.key) : undefined
  return typeof value === 'string' || typeof value === 'number' ? value : column.sortBy?.(row)
}

/** The words that a row is known by. */
function nameOf<Row>(column: TableColumn<Row>, row: Row, key: string | number): string {
  for (const name of [cellContent(column, row), column.sortBy?.(row)])
    if (typeof name === 'number' || (typeof name === 'string' && name !== '')) return String(name)
  return String(key)
}

/** True while the element has more in it than it shows, so that the keyboard must be able to scroll it. */
export function useOverflows<E extends HTMLElement = HTMLElement>() {
  const ref = useRef<E>(null)
  const [overflows, setOverflows] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () =>
      setOverflows(box.scrollWidth > box.clientWidth + 1 || box.scrollHeight > box.clientHeight + 1)
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    if (box.firstElementChild) observer.observe(box.firstElementChild)
    measure()
    return () => observer.disconnect()
  }, [])
  return [ref, overflows] as const
}

export function Table<Row>({
  className,
  caption,
  columns,
  rows,
  rowKey,
  sort: controlled,
  defaultSort = null,
  onSortChange,
  presorted = false,
  renderDetail,
  hasDetail,
  expanded: controlledExpanded,
  defaultExpanded = [],
  onExpandedChange,
  detailLabel,
  pinned = false,
  loading = false,
  error,
  onRetry,
  emptyText = 'Nothing to show',
  loadingText = 'Loading',
  errorTitle = 'Could not load',
  retryLabel = 'Try again',
  ...rest
}: TableProps<Row>) {
  const locale = useLocale()
  const [own, setOwn] = useState<TableSort | null>(defaultSort)
  const sort = controlled === undefined ? own : controlled
  const [box, scrolls] = useOverflows()
  const [ownExpanded, setOwnExpanded] = useState(defaultExpanded)
  const expanded = controlledExpanded ?? ownExpanded
  const [opening, setOpening] = useState<string | number | null>(null)
  const captionId = useId()
  const failed = !loading && error !== undefined && error !== null && error !== false
  const empty = !loading && !failed && rows.length === 0
  const naming = columns.findIndex((column) => !column.control)
  const openKeys = new Set(expanded)
  const pins = pinned ? naming + 1 : 0
  usePinned(
    box,
    columns
      .slice(0, pins)
      .map((column) => column.key)
      .join(),
  )
  const pin = (i: number) =>
    i < pins ? { 'data-pinned': i === naming ? 'last' : '', style: pinAt(i) } : undefined

  const toggle = (key: string) => {
    const next: TableSort = {
      key,
      direction: sort?.key === key && sort.direction === 'ascending' ? 'descending' : 'ascending',
    }
    setOwn(next)
    onSortChange?.(next)
  }

  const open = (key: string | number, on: boolean) => {
    const others = expanded.filter((other) => other !== key)
    const next = on ? [...others, key] : others
    setOwnExpanded(next)
    setOpening(on ? key : null)
    onExpandedChange?.(next)
  }

  const draw = (row: Row, at: number) => {
    const key = rowKey(row)
    const opens = renderDetail !== undefined && (hasDetail?.(row) ?? true)
    const isOpen = opens && openKeys.has(key)
    const name = `${captionId}-name-${at}`
    const under = `${captionId}-under-${at}`
    return (
      <Fragment key={key}>
        <tr data-open={isOpen || undefined}>
          {columns.map((column, i) => {
            if (i !== naming) {
              return (
                <td key={column.key} data-align={column.align} {...pin(i)}>
                  {cellContent(column, row)}
                </td>
              )
            }
            return (
              <th
                key={column.key}
                scope="row"
                data-align={column.align}
                // Without the button, or its name would be read with every cell of the row.
                aria-labelledby={opens ? name : undefined}
                {...pin(i)}
              >
                {renderDetail ? (
                  <div className="dz-table-name">
                    {opens ? (
                      <Opener
                        label={detailLabel?.(row) ?? `Details of ${nameOf(column, row, key)}`}
                        open={isOpen}
                        controls={under}
                        onPress={() => open(key, !isOpen)}
                      />
                    ) : null}
                    <div id={name}>{cellContent(column, row)}</div>
                  </div>
                ) : (
                  cellContent(column, row)
                )}
              </th>
            )
          })}
        </tr>
        {isOpen ? (
          <Detail
            id={under}
            columns={columns.length}
            opening={opening === key}
            onOpened={() => setOpening(null)}
          >
            {renderDetail(row)}
          </Detail>
        ) : null}
      </Fragment>
    )
  }

  const note = (children: ReactNode) => (
    <tr>
      <td className="dz-table-note" colSpan={columns.length}>
        <div>{children}</div>
      </td>
    </tr>
  )

  return (
    <div className={className ? `dz-table ${className}` : 'dz-table'}>
      <section
        ref={box}
        className={[
          'dz-table-scroll',
          renderDetail || pins > 0 ? 'dz-table-view' : '',
          pins > 0 ? 'dz-table-pins' : '',
        ]
          .filter(Boolean)
          .join(' ')}
        aria-labelledby={scrolls ? captionId : undefined}
        // Always focusable by script, so focus has somewhere to go when Retry disappears.
        tabIndex={scrolls ? 0 : -1}
      >
        <table {...rest} aria-busy={loading || undefined}>
          <caption>
            <span id={captionId}>{caption}</span>
            {/* A fixed height, so starting to load does not move the rows. */}
            <div className="dz-table-busy">
              {loading ? <Wire signal="busy" options={BUSY} /> : null}
            </div>
          </caption>
          <thead>
            <tr>
              {columns.map((column, i) => {
                const direction = sort?.key === column.key ? sort.direction : undefined
                return (
                  <th
                    key={column.key}
                    scope="col"
                    className={renderDetail && i === naming ? 'dz-table-names' : undefined}
                    data-align={column.align}
                    aria-sort={column.sortBy ? direction : undefined}
                    {...pin(i)}
                  >
                    {column.sortBy ? (
                      <button type="button" onClick={() => toggle(column.key)}>
                        {column.header}
                        <span className="dz-table-arrow" aria-hidden="true">
                          {direction ? (
                            <Icon name={direction === 'ascending' ? 'arrow-up' : 'arrow-down'} />
                          ) : null}
                        </span>
                      </button>
                    ) : (
                      column.header
                    )}
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {failed
              ? note(
                  <>
                    <Wire className="dz-table-broken" signal="failed" options={BROKEN} />
                    <div role="alert">
                      <strong>{errorTitle}</strong>
                      <p>{error}</p>
                    </div>
                    {onRetry ? (
                      <Button
                        variant="quiet"
                        onClick={() => {
                          box.current?.focus()
                          onRetry()
                        }}
                      >
                        {retryLabel}
                      </Button>
                    ) : null}
                  </>,
                )
              : empty
                ? note(emptyText)
                : loading && rows.length === 0
                  ? note(
                      <span className="dz-table-placeholder">
                        <span className="dz-table-bar" />
                        <span className="dz-table-bar" />
                        <span className="dz-table-bar" />
                      </span>,
                    )
                  : (presorted ? rows : sortRows(rows, columns, sort, locale)).map(draw)}
          </tbody>
        </table>
      </section>
      <span role="status" className="dz-hidden">
        {loading ? loadingText : null}
      </span>
    </div>
  )
}
