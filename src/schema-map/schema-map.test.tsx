import { readFileSync } from 'node:fs'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SchemaMap, type SchemaRelation, type SchemaTable } from '.'

const tables: SchemaTable[] = [
  {
    name: 'works',
    group: 'Catalogue',
    columns: [
      { name: 'id', type: 'uuid', key: 'primary' },
      { name: 'title', type: 'text' },
    ],
  },
  {
    name: 'editions',
    columns: [
      { name: 'id', type: 'uuid', key: 'primary' },
      { name: 'work_id', type: 'uuid', key: 'foreign', nullable: true },
      ...Array.from({ length: 12 }, (_, i) => ({ name: `extra_${i}`, type: 'text' })),
    ],
  },
  { name: 'staff', columns: [{ name: 'email', type: 'text', key: 'unique' }] },
]
const relations: SchemaRelation[] = [
  { from: ['editions', 'work_id'], to: ['works', 'id'], enforced: false },
]
const button = (name: string | RegExp) => screen.getByRole('button', { name })
const itemOf = (table: string) => {
  const item = button(table).closest('li')
  if (!item) throw new Error(`${table} is not in a list`)
  return item
}

describe('SchemaMap', () => {
  it('lists columns, and what refers to what, in words', () => {
    render(<SchemaMap label="Library" tables={tables} relations={relations} />)
    const rows = within(itemOf('editions')).getAllByRole('listitem')
    expect(rows[1]?.textContent).toBe(
      'work_id uuid?, foreign key, can be empty, refers to works id, not enforced',
    )
    expect(itemOf('works').textContent).toContain('Referred to by editions work_id')
    expect(screen.getByText('3 tables, 1 relation')).toBeDefined()
  })

  it('says what is one to one or many to many, and goes on saying it without columns', async () => {
    const pairs: SchemaRelation[] = [
      { from: ['editions', 'work_id'], to: ['works', 'id'], kind: 'many-to-many' },
      { from: ['staff', 'email'], to: ['works', 'title'] },
    ]
    render(<SchemaMap label="Library" tables={tables} relations={pairs} />)
    expect(itemOf('staff').textContent).toContain('refers to works title, one to one')
    expect(itemOf('works').textContent).toContain('Referred to by editions work_id, many to many')
    await userEvent.click(button('Names only'))
    expect(
      within(itemOf('editions')).getByText('work_id refers to works id, many to many'),
    ).toBeDefined()
    expect(
      within(itemOf('staff')).getByText('email refers to works title, one to one'),
    ).toBeDefined()
  })

  it('keeps a table chosen when it is pressed, and lets go when it is pressed again', async () => {
    const onSelect = vi.fn()
    render(<SchemaMap label="Library" tables={tables} relations={relations} onSelect={onSelect} />)
    await userEvent.click(button('works'))
    expect(onSelect).toHaveBeenLastCalledWith('works')
    expect(button('works').getAttribute('aria-pressed')).toBe('true')
    await userEvent.click(button('works'))
    expect(onSelect).toHaveBeenLastCalledWith(null)
  })

  it('finds tables by their name and by a column, and marks only those', async () => {
    render(<SchemaMap label="Library" tables={tables} relations={relations} />)
    const search = screen.getByRole('searchbox', { name: 'Find a table or column' })
    const near = () => tables.map(({ name }) => itemOf(name).hasAttribute('data-near'))
    await userEvent.type(search, 'WORK')
    expect(screen.getByText('2 tables match. Enter goes to the next')).toBeDefined()
    expect(near()).toEqual([true, true, false])
    await userEvent.clear(search)
    await userEvent.type(search, 'nothing')
    expect(screen.getByText('No table matches')).toBeDefined()
    expect(near()).toEqual([false, false, false])
  })

  it('shows names only, for one table or for all', async () => {
    const onCollapsedChange = vi.fn()
    render(
      <SchemaMap
        label="Library"
        tables={tables}
        relations={relations}
        onCollapsedChange={onCollapsedChange}
      />,
    )
    await userEvent.click(button('Hide the columns of works'))
    expect(onCollapsedChange).toHaveBeenLastCalledWith(['works'])
    expect(screen.queryByText('title')).toBeNull()
    expect(button('Show the columns of works').getAttribute('aria-expanded')).toBe('false')
    // What refers to it is still said.
    expect(itemOf('works').textContent).toContain('Referred to by editions work_id')
    await userEvent.click(button('Names only'))
    expect(onCollapsedChange).toHaveBeenLastCalledWith(['works', 'editions', 'staff'])
    await userEvent.click(button('Show columns'))
    expect(screen.getByText('title')).toBeDefined()
  })

  it('shortens a long table, and never hides a key', async () => {
    render(<SchemaMap label="Library" tables={tables} relations={relations} columnLimit={3} />)
    const shown = () => itemOf('editions').querySelectorAll('[data-dw-port]').length
    expect(shown()).toBe(3)
    expect(within(itemOf('editions')).getByText('work_id')).toBeDefined()
    await userEvent.click(button('11 more columns'))
    expect(shown()).toBe(14)
    await userEvent.click(button('Fewer columns'))
    expect(shown()).toBe(3)
  })

  it('has one Tab stop for all tables, and then the controls of that one', async () => {
    render(<SchemaMap label="Library" tables={tables} relations={relations} />)
    button('Names only').focus()
    await userEvent.tab()
    expect(document.activeElement).toBe(button('works'))
    await userEvent.tab()
    expect(document.activeElement).toBe(button('Hide the columns of works'))
    await userEvent.keyboard('{Escape}')
    expect(document.activeElement).toBe(button('works'))
  })

  it.each([
    ['names', true],
    ['full', false],
  ])('hides the buttons in tables when they are too small to read: %s', (detail, hidden) => {
    render(<SchemaMap label="Library" tables={tables} relations={relations} />)
    const css = readFileSync('src/schema-map/schema-map.css', 'utf8')
    const hides = /([^{}/]+)\{\s*visibility: hidden/.exec(css)?.[1]?.trim() ?? 'nothing'
    const canvas = screen.getByRole('region', { name: 'Library' })
    canvas.dataset.detail = detail
    for (const one of ['.dw-schema-toggle', '.dw-schema-more'])
      expect(canvas.querySelector(one)?.matches(hides)).toBe(hidden)
  })

  it('renders on a server, and says when there are no tables', () => {
    expect(
      renderToString(<SchemaMap label="Library" tables={tables} relations={relations} />),
    ).toContain('work_id')
    render(<SchemaMap label="Library" tables={[]} relations={[]} />)
    expect(screen.getByText('No tables yet')).toBeDefined()
  })
})
