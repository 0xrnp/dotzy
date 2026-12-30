/** Every text the table supplies itself. */
export interface DataTableLabels {
  search: string
  clearSearch: string
  noMatch: (search: string) => string
  /** The rows there are, or that match while `searching`. A filter is a search too. */
  rows: (count: number, searching: boolean) => string
  columns: string
  selectRow: (row: string) => string
  /** The checkbox in the heading. `paged` means there are more rows than these. */
  selectPage: (count: number, paged: boolean) => string
  /** The button that goes on from this page to every row, or every match while `searching`. */
  selectAll: (count: number, searching: boolean) => string
  /** `elsewhere` of the chosen rows are not on this page. */
  selected: (count: number, elsewhere: number) => string
  clearSelection: string
  /** Heading of the column of row menus. */
  actions: string
  rowActions: (row: string) => string
  pages: string
  range: (from: number, to: number, total: number) => string
  previous: string
  next: string
  /** The button that shows what stands under a row. */
  detail?: ((row: string) => string) | undefined
  /** Stands in for the rows when a filter leaves out all of them. */
  noneLeft?: string | undefined
}

export function labelsIn(locale: string | undefined): Required<DataTableLabels> {
  const number = (n: number) => n.toLocaleString(locale)
  const rows = (n: number) => `${number(n)} ${n === 1 ? 'row' : 'rows'}`
  return {
    search: 'Search',
    clearSearch: 'Clear search',
    noMatch: (search) => `Nothing matches “${search}”`,
    rows: (count, searching) => (searching ? `${rows(count)} found` : rows(count)),
    columns: 'Columns',
    selectRow: (row) => `Select ${row}`,
    selectPage: (count, paged) =>
      paged ? `Select the ${rows(count)} on this page` : `Select all ${rows(count)}`,
    selectAll: (count, searching) =>
      searching ? `Select all ${number(count)} found` : `Select all ${number(count)}`,
    selected: (count, elsewhere) =>
      elsewhere > 0
        ? `${number(count)} selected, ${number(elsewhere)} not on this page`
        : `${number(count)} selected`,
    clearSelection: 'Clear',
    actions: 'Actions',
    rowActions: (row) => `Actions for ${row}`,
    pages: 'Pages',
    range: (from, to, total) => `${number(from)} to ${number(to)} of ${number(total)}`,
    previous: 'Previous page',
    next: 'Next page',
    detail: (row) => `Details of ${row}`,
    noneLeft: 'Nothing matches the filter',
  }
}
