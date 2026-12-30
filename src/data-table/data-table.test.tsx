import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Filter, FilterField } from '../filter-builder'
import { DataTable, type DataTableColumn, type DataTableProps, type DataTableQuery } from '.'

interface Item {
  id: number
  name: string
  size: number
}

const items: Item[] = Array.from({ length: 25 }, (_, i) => ({
  id: i + 1,
  name: `node-${i + 1}`,
  size: (i * 7) % 25,
}))
const columns: DataTableColumn<Item>[] = [
  { key: 'name', header: 'name', sortBy: (item) => item.name },
  { key: 'size', header: 'size', sortBy: (item) => item.size },
  { key: 'id', header: 'id' },
]
const table = (props: Partial<DataTableProps<Item>> = {}) => (
  <DataTable
    caption="nodes"
    columns={columns}
    rows={items}
    rowKey={(item) => item.id}
    pageSize={10}
    {...props}
  />
)
const names = () => screen.queryAllByRole('rowheader').map((cell) => cell.textContent)
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const box = (name: string | RegExp) => screen.getByRole('checkbox', { name })
const checked = () =>
  screen
    .getAllByRole<HTMLInputElement>('checkbox')
    .filter((input) => input.checked)
    .map((input) => input.getAttribute('aria-label'))

describe('DataTable', () => {
  it('is a Table until something is turned on', () => {
    render(table({ pageSize: undefined }))
    expect(names()).toHaveLength(25)
    expect(screen.queryByRole('checkbox')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
  })

  it('sorts everything before it cuts pages', async () => {
    render(table())
    await userEvent.click(button('size'))
    expect(names().slice(0, 3)).toEqual(['node-1', 'node-19', 'node-12'])
    await userEvent.click(button('Next page'))
    await userEvent.click(button('Next page'))
    expect(names()).toHaveLength(5)
    expect(screen.getByText('21 to 25 of 25')).toBeTruthy()
    // It keeps focus at the end, and does nothing more.
    expect(document.activeElement).toBe(button('Next page'))
    expect(button('Next page').getAttribute('aria-disabled')).toBe('true')
    await userEvent.keyboard('{Enter}')
    expect(names()).toHaveLength(5)
  })

  it('still names a row by its first column when there are checkboxes', () => {
    render(table({ selectable: true }))
    expect(names()[0]).toBe('node-1')
    expect(box('Select node-1')).toBeTruthy()
  })

  it('keeps the choice across pages and sorting', async () => {
    const onSelectedChange = vi.fn()
    render(table({ selectable: true, onSelectedChange }))
    await userEvent.click(box('Select node-2'))
    await userEvent.click(button('Next page'))
    await userEvent.click(box('Select node-12'))
    expect(onSelectedChange).toHaveBeenLastCalledWith([2, 12])
    expect(screen.getByText('2 selected, 1 not on this page')).toBeTruthy()
    await userEvent.click(button('name'))
    await userEvent.click(button('Previous page'))
    expect(checked()).toEqual(['Select node-2'])
    await userEvent.click(button('Clear'))
    expect(onSelectedChange).toHaveBeenLastCalledWith([])
    expect(document.activeElement).toBe(box('Select the 10 rows on this page'))
  })

  it('says whether it chooses this page or everything', async () => {
    const onSelectedChange = vi.fn()
    render(table({ selectable: true, onSelectedChange }))
    const page = box('Select the 10 rows on this page')
    await userEvent.click(box('Select node-3'))
    expect((page as HTMLInputElement).indeterminate).toBe(true)
    await userEvent.click(page)
    expect(onSelectedChange.mock.lastCall?.[0]).toHaveLength(10)
    expect(screen.getByText('10 selected')).toBeTruthy()
    await userEvent.click(button('Select all 25'))
    expect(onSelectedChange.mock.lastCall?.[0]).toHaveLength(25)
    expect(screen.getByText('25 selected, 15 not on this page')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Select all/ })).toBeNull()
  })

  it('says all rows when there is one page', () => {
    render(table({ selectable: true, pageSize: undefined }))
    expect(box('Select all 25 rows')).toBeTruthy()
  })

  it('searches every column and says when nothing matches', async () => {
    render(table({ searchable: true }))
    await userEvent.type(screen.getByRole('searchbox', { name: 'Search' }), 'NODE-2')
    expect(names()).toEqual(['node-2', ...[20, 21, 22, 23, 24, 25].map((n) => `node-${n}`)])
    expect(screen.getByText('7 rows found')).toBeTruthy()
    await userEvent.type(screen.getByRole('searchbox'), 'x')
    expect(screen.getByText('Nothing matches “NODE-2x”')).toBeTruthy()
    await userEvent.click(button('Clear search'))
    expect(names()).toHaveLength(10)
  })

  it('goes back to the last page that exists when rows are removed', async () => {
    const { rerender } = render(table({ defaultPage: 3 }))
    expect(names()).toHaveLength(5)
    rerender(table({ defaultPage: 3, rows: items.slice(0, 12) }))
    expect(names()).toEqual(['node-11', 'node-12'])
  })

  it('counts only chosen rows that still exist', () => {
    render(table({ selectable: true, selected: [1, 99] }))
    expect(screen.getByText('1 selected')).toBeTruthy()
  })

  it('hides columns, but never the one that names the row', async () => {
    const onHiddenColumnsChange = vi.fn()
    render(table({ hideable: true, onHiddenColumnsChange }))
    await userEvent.click(button('Columns'))
    const dialog = await screen.findByRole('dialog', { name: 'Columns' })
    expect(within(dialog).queryByRole('checkbox', { name: 'name' })).toBeNull()
    await userEvent.click(within(dialog).getByRole('checkbox', { name: 'size' }))
    expect(onHiddenColumnsChange).toHaveBeenCalledWith(['size'])
    expect(screen.queryByRole('columnheader', { name: 'size' })).toBeNull()
  })

  it('runs a bulk action once, and gives it the chosen rows', async () => {
    let finish = () => {}
    const run = vi.fn(() => new Promise<void>((done) => (finish = done)))
    const { container } = render(
      table({ selectable: true, bulkActions: [{ label: 'delete', run }] }),
    )
    // Not reachable before there is something to act on.
    expect(container.querySelector('.dz-data-table-bulk')?.hasAttribute('inert')).toBe(true)
    await userEvent.click(box('Select node-4'))
    expect(container.querySelector('.dz-data-table-bulk')?.hasAttribute('inert')).toBe(false)
    await userEvent.dblClick(button('delete'))
    expect(run).toHaveBeenCalledTimes(1)
    expect(run).toHaveBeenCalledWith([4], { page: 1, pageSize: 10, search: '', sort: null })
    await act(async () => finish())
  })

  it('opens a menu for its own row', async () => {
    const onSelect = vi.fn()
    render(
      table({ rowActions: (item) => [{ label: 'Restart', onSelect: () => onSelect(item.id) }] }),
    )
    await userEvent.click(button('Actions for node-6'))
    await userEvent.click(await screen.findByRole('menuitem', { name: 'Restart' }))
    expect(onSelect).toHaveBeenCalledWith(6)
  })

  it('keeps rows open while others are looked at', async () => {
    render(
      table({
        selectable: true,
        searchable: true,
        renderDetail: (item) => `more about ${item.name}`,
        rowLabel: (item) => `machine ${item.id}`,
      }),
    )
    await userEvent.click(button('Details of machine 3'))
    await userEvent.click(box('Select machine 3'))
    expect(screen.getByText('more about node-3')).toBeTruthy()
    await userEvent.click(button('Next page'))
    expect(screen.queryByText('more about node-3')).toBeNull()
    await userEvent.click(button('Previous page'))
    expect(screen.getByText('more about node-3')).toBeTruthy()
    await userEvent.type(screen.getByRole('searchbox'), 'node-4')
    expect(screen.queryByText('more about node-3')).toBeNull()
    await userEvent.clear(screen.getByRole('searchbox'))
    expect(button('Details of machine 3').getAttribute('aria-expanded')).toBe('true')
    expect(checked()).toEqual(['Select machine 3'])
  })

  it('keeps the checkboxes in place together with the names', () => {
    render(table({ selectable: true, pinned: true }))
    const row = box('Select node-1').closest('tr')
    expect([...(row?.children ?? [])].map((cell) => cell.hasAttribute('data-pinned'))).toEqual([
      true,
      true,
      false,
      false,
    ])
  })
})

const fields: FilterField[] = [
  { key: 'size', label: 'size', type: 'number' },
  { key: 'name', label: 'name', type: 'text' },
]
const atLeast = (value?: number): Filter => ({
  match: 'all',
  rules: [{ field: 'size', operator: 'at-least', value }],
})

describe('DataTable with a filter', () => {
  it('leaves out what does not match, together with the search', async () => {
    render(table({ searchable: true, filter: atLeast(20), filterFields: fields }))
    expect(screen.getByText('5 rows found')).toBeTruthy()
    expect(names()).toEqual(['node-4', 'node-8', 'node-11', 'node-15', 'node-22'])
    await userEvent.type(screen.getByRole('searchbox'), 'node-1')
    expect(names()).toEqual(['node-11', 'node-15'])
  })

  it('starts at the first page again, but not for a rule that is not finished', async () => {
    const { rerender } = render(table({ filter: atLeast(1), filterFields: fields }))
    await userEvent.click(button('Next page'))
    expect(screen.getByText('11 to 20 of 24')).toBeTruthy()
    const [rule] = atLeast(1).rules
    const more: Filter = {
      match: 'all',
      rules: [rule as Filter['rules'][number], { field: 'name', operator: 'contains', value: '' }],
    }
    rerender(table({ filter: more, filterFields: fields }))
    expect(screen.getByText('11 to 20 of 24')).toBeTruthy()
    rerender(table({ filter: atLeast(2), filterFields: fields }))
    expect(screen.getByText('1 to 10 of 23')).toBeTruthy()
    rerender(table())
    expect(screen.getByText('1 to 10 of 25')).toBeTruthy()
  })

  it('says that it is the filter that leaves out all rows', () => {
    const { rerender } = render(table({ filter: atLeast(99), emptyText: 'no nodes yet' }))
    expect(screen.getByText('Nothing matches the filter')).toBeTruthy()
    rerender(table({ filter: atLeast(99), emptyText: 'no nodes yet', rows: [] }))
    expect(screen.getByText('no nodes yet')).toBeTruthy()
  })

  it('gives the filter to bulk actions', async () => {
    const run = vi.fn()
    const filter = atLeast(20)
    render(table({ selectable: true, filter, bulkActions: [{ label: 'delete', run }] }))
    await userEvent.click(box('Select node-4'))
    await userEvent.click(button('delete'))
    expect(run.mock.lastCall?.[1]).toEqual({
      page: 1,
      pageSize: 10,
      search: '',
      sort: null,
      filter,
    })
  })
})

describe('DataTable paged by a server', () => {
  const served = (props: Partial<DataTableProps<Item>> = {}) =>
    table({ rows: items.slice(0, 10).reverse(), rowCount: 4210, selectable: true, ...props })

  it('shows the rows as they came and asks for others', async () => {
    const onQueryChange = vi.fn()
    render(served({ onQueryChange }))
    expect(names()[0]).toBe('node-10')
    expect(screen.getByText('1 to 10 of 4,210')).toBeTruthy()
    await userEvent.click(button('Next page'))
    expect(onQueryChange).toHaveBeenLastCalledWith({
      page: 2,
      pageSize: 10,
      search: '',
      sort: null,
    })
    await userEvent.click(button('name'))
    expect(onQueryChange.mock.lastCall?.[0]).toMatchObject({
      sort: { key: 'name', direction: 'ascending' },
    })
    expect(names()[0]).toBe('node-10')
  })

  it('asks for a search once typing pauses, from the first page', async () => {
    const onQueryChange = vi.fn()
    render(served({ onQueryChange, searchable: true, defaultPage: 3 }))
    await userEvent.type(screen.getByRole('searchbox'), 'abc')
    expect(onQueryChange).not.toHaveBeenCalled()
    await waitFor(() => expect(onQueryChange).toHaveBeenCalledTimes(1))
    expect(onQueryChange.mock.lastCall?.[0]).toMatchObject({ page: 1, search: 'abc' })
  })

  it('can choose rows it never loaded, and says so', async () => {
    const onSelectedChange = vi.fn()
    render(served({ onSelectedChange }))
    await userEvent.click(box('Select the 10 rows on this page'))
    await userEvent.click(button('Select all 4,210'))
    expect(onSelectedChange).toHaveBeenLastCalledWith('all')
    expect(screen.getByText('4,210 selected, 4,200 not on this page')).toBeTruthy()
    // Taking one away leaves the rest of this page, which can be named.
    await userEvent.click(box('Select node-5'))
    expect(onSelectedChange.mock.lastCall?.[0]).toHaveLength(9)
  })

  describe('and filtered by it', () => {
    beforeEach(() => void vi.useFakeTimers())
    afterEach(() => void vi.useRealTimers())
    const pause = () => act(() => void vi.advanceTimersByTime(300))
    const type = (value: string) =>
      fireEvent.change(screen.getByRole('searchbox'), { target: { value } })

    it('asks for a new filter after a pause, and not for the same one', () => {
      const onQueryChange = vi.fn()
      const page = (filter?: Filter) => served({ onQueryChange, filter, defaultPage: 3 })
      const { rerender } = render(page(atLeast(3)))
      pause()
      rerender(page(atLeast(3)))
      pause()
      expect(onQueryChange).not.toHaveBeenCalled()
      rerender(page(atLeast(4)))
      rerender(page(atLeast(5)))
      expect(onQueryChange).not.toHaveBeenCalled()
      pause()
      expect(onQueryChange).toHaveBeenCalledTimes(1)
      expect(onQueryChange).toHaveBeenLastCalledWith({
        page: 1,
        pageSize: 10,
        search: '',
        sort: null,
        filter: atLeast(5),
      })
      // It is not its work to leave out rows.
      expect(names()).toHaveLength(10)
      rerender(page())
      pause()
      expect(onQueryChange).toHaveBeenCalledTimes(2)
      expect(onQueryChange.mock.lastCall?.[0]).not.toHaveProperty('filter')
    })

    it.each(['search first', 'filter first'])(
      'sends both when they change together: %s',
      (order) => {
        const onQueryChange = vi.fn()
        const page = (filter: Filter) => served({ onQueryChange, filter, searchable: true })
        const { rerender } = render(page(atLeast(1)))
        if (order === 'search first') type('abc')
        rerender(page(atLeast(2)))
        if (order === 'filter first') type('abc')
        pause()
        expect(onQueryChange).toHaveBeenCalledTimes(1)
        expect(onQueryChange.mock.lastCall?.[0]).toMatchObject({
          search: 'abc',
          filter: atLeast(2),
        })
      },
    )

    it('sends what waits along with a new order, and nothing old after it', () => {
      const asked: DataTableQuery[] = []
      const page = (filter: Filter) =>
        served({ onQueryChange: (query) => asked.push(query), filter, page: 3 })
      const { rerender } = render(page(atLeast(1)))
      rerender(page(atLeast(2)))
      fireEvent.click(button('name'))
      pause()
      expect(asked).toEqual([
        {
          page: 1,
          pageSize: 10,
          search: '',
          sort: { key: 'name', direction: 'ascending' },
          filter: atLeast(2),
        },
      ])
    })

    it('ends a choice of everything', () => {
      const onSelectedChange = vi.fn()
      const page = (filter: Filter) => served({ onSelectedChange, filter, defaultSelected: 'all' })
      const { rerender } = render(page(atLeast(1)))
      rerender(page(atLeast(1)))
      expect(onSelectedChange).not.toHaveBeenCalled()
      rerender(page(atLeast(2)))
      expect(onSelectedChange).toHaveBeenCalledWith([])
    })
  })
})
