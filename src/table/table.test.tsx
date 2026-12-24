import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { Table, type TableColumn, type TableProps } from '.'

interface Item {
  id: number
  name: string
  count: number | null
}

const rows: Item[] = [
  { id: 1, name: 'node-10', count: 9 },
  { id: 2, name: 'node-2', count: 100 },
  { id: 3, name: 'Alpha', count: null },
  { id: 4, name: 'beta', count: 9 },
]

const columns: TableColumn<Item>[] = [
  { key: 'name', header: 'name', sortBy: (r) => r.name },
  { key: 'count', header: 'count', sortBy: (r) => r.count, align: 'end' },
  { key: 'id', header: 'id' },
]

const table = (props: Partial<TableProps<Item>> = {}) => (
  <Table caption="nodes" columns={columns} rows={rows} rowKey={(r) => r.id} {...props} />
)
const names = () => screen.queryAllByRole('rowheader').map((cell) => cell.textContent)
const header = (name: string) => screen.getByRole('columnheader', { name })

describe('Table', () => {
  it('is a named table with column and row headers', () => {
    render(table())
    expect(screen.getByRole('table', { name: 'nodes' })).toBeTruthy()
    expect(header('name').getAttribute('scope')).toBe('col')
    expect(screen.getAllByRole('rowheader')[0]?.getAttribute('scope')).toBe('row')
    expect(within(header('id')).queryByRole('button')).toBeNull()
  })

  it('sorts strings naturally, both ways, and says which way', async () => {
    const onSortChange = vi.fn()
    render(table({ onSortChange }))
    expect(names()).toEqual(['node-10', 'node-2', 'Alpha', 'beta'])
    await userEvent.click(screen.getByRole('button', { name: 'name' }))
    expect(names()).toEqual(['Alpha', 'beta', 'node-2', 'node-10'])
    expect(header('name').getAttribute('aria-sort')).toBe('ascending')
    expect(header('count').getAttribute('aria-sort')).toBeNull()
    await userEvent.keyboard('{Enter}')
    expect(names()).toEqual(['node-10', 'node-2', 'beta', 'Alpha'])
    expect(onSortChange).toHaveBeenLastCalledWith({ key: 'name', direction: 'descending' })
  })

  it('sorts numbers by size, keeps ties in order and missing values last', async () => {
    render(table())
    await userEvent.click(screen.getByRole('button', { name: 'count' }))
    expect(names()).toEqual(['node-10', 'beta', 'node-2', 'Alpha'])
    await userEvent.click(screen.getByRole('button', { name: 'count' }))
    expect(names()).toEqual(['node-2', 'node-10', 'beta', 'Alpha'])
  })

  it('leaves a controlled sort to its owner', async () => {
    const onSortChange = vi.fn()
    render(table({ sort: { key: 'name', direction: 'ascending' }, onSortChange }))
    await userEvent.click(screen.getByRole('button', { name: 'count' }))
    expect(onSortChange).toHaveBeenCalledWith({ key: 'count', direction: 'ascending' })
    expect(names()).toEqual(['Alpha', 'beta', 'node-2', 'node-10'])
  })

  it('says it is loading and keeps its columns', () => {
    const { rerender } = render(table())
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    rerender(table({ loading: true, rows: [] }))
    expect(status.textContent).toBe('Loading')
    expect(screen.getByRole('table').getAttribute('aria-busy')).toBe('true')
    expect(screen.getAllByRole('columnheader')).toHaveLength(3)
    expect(screen.queryByText('Nothing to show')).toBeNull()
  })

  it('says when it is empty', () => {
    render(table({ rows: [], emptyText: 'no nodes' }))
    expect(screen.getByRole('cell', { name: 'no nodes' })).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('shows an error that is not the empty state, and can retry', async () => {
    const onRetry = vi.fn()
    render(table({ rows: [], error: 'no answer', onRetry }))
    expect(screen.getByRole('alert').textContent).toBe('Could not loadno answer')
    expect(screen.queryByText('Nothing to show')).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
    expect(document.activeElement).toBe(screen.getByRole('table').parentElement)
  })

  it('infers the row type from the rows', () => {
    render(
      <Table
        caption="inferred"
        rows={rows}
        rowKey={(r) => {
          expectTypeOf(r).toEqualTypeOf<Item>()
          return r.id
        }}
        columns={[
          {
            key: 'name',
            header: 'name',
            cell: (r) => {
              expectTypeOf(r).toEqualTypeOf<Item>()
              return r.name.toUpperCase()
            },
          },
        ]}
      />,
    )
    expect(names()).toContain('ALPHA')
  })
})
