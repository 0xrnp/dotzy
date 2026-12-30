import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Dotzy } from '../look/provider'
import { Menu, type MenuEntry } from '.'

const gone = () => waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
const focused = (name: RegExp) =>
  waitFor(() => expect(screen.getByRole('menuitem', { name })).toBe(document.activeElement))

function setup(items: readonly MenuEntry[], props: { open?: boolean } = {}) {
  render(
    <Dotzy>
      <Menu trigger={<Button>actions</Button>} items={items} {...props} />
    </Dotzy>,
  )
  return screen.queryByRole('button', { name: 'actions' })
}

async function openByKeyboard(trigger: HTMLElement | null) {
  trigger?.focus()
  await userEvent.keyboard('{Enter}')
  await screen.findByRole('menu')
}

function View({ onSort = () => {}, deep = false }: { onSort?: () => void; deep?: boolean }) {
  const [hidden, setHidden] = useState(false)
  const [sort, setSort] = useState<string | null>(null)
  const items: Exclude<MenuEntry, { items: unknown }>[] = [
    { label: 'Refresh', onSelect: () => {} },
    { label: 'Show hidden files', checked: hidden, onCheckedChange: setHidden },
    {
      label: 'Sort by',
      value: sort,
      onValueChange: (next) => {
        onSort()
        setSort(next)
      },
      options: [
        { value: 'name', label: 'Name' },
        { value: 'date', label: 'Date', disabled: true },
        { value: 'size', label: 'Size' },
      ],
    },
  ]
  return (
    <Dotzy>
      <Menu trigger={<Button>view</Button>} items={deep ? [{ label: 'More', items }] : items} />
    </Dotzy>
  )
}

describe('Menu', () => {
  it('opens and chooses by keyboard, then returns focus to the trigger', async () => {
    const restart = vi.fn()
    const rename = vi.fn()
    const trigger = setup([
      { label: 'Restart', onSelect: restart, shortcut: 'R' },
      { separator: true },
      { label: 'Rename', onSelect: rename },
    ])
    await openByKeyboard(trigger)
    expect(screen.getByRole('menu').closest('[data-dz-portal]')).not.toBeNull()
    await focused(/Restart/)
    await userEvent.keyboard('{ArrowDown}')
    await focused(/Rename/)
    await userEvent.keyboard('{Enter}')
    expect(rename).toHaveBeenCalledTimes(1)
    expect(restart).not.toHaveBeenCalled()
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('does nothing for a disabled item, and Escape closes', async () => {
    const onSelect = vi.fn()
    const trigger = setup([{ label: 'Roll back', onSelect, disabled: true }])
    await openByKeyboard(trigger)
    const item = screen.getByRole('menuitem', { name: 'Roll back' })
    expect(item.getAttribute('aria-disabled')).toBe('true')
    await userEvent.keyboard('{Enter}')
    await userEvent.click(item)
    expect(onSelect).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('chooses from a submenu by keyboard', async () => {
    const onSelect = vi.fn()
    const trigger = setup([{ label: 'Move to', items: [{ label: 'Mumbai', onSelect }] }])
    await openByKeyboard(trigger)
    await focused(/Move to/)
    await userEvent.keyboard('{ArrowRight}')
    await focused(/Mumbai/)
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledTimes(1)
    await gone()
  })

  it('stays as its controlled open prop says, and says when it is empty', async () => {
    setup([], { open: true })
    await screen.findByRole('menuitem', { name: 'No actions' })
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeNull()
  })

  const tick = () => screen.getByRole('menuitemcheckbox', { name: 'Show hidden files' })
  const radio = (name: string) => screen.getByRole('menuitemradio', { name })
  const drawn = (item: HTMLElement) => item.querySelector('.dz-pick')?.hasAttribute('data-checked')

  it('turns an item on and off by keyboard and stays open', async () => {
    render(<View />)
    await openByKeyboard(screen.getByRole('button', { name: 'view' }))
    await focused(/Refresh/)
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(tick()).toBe(document.activeElement))
    expect(tick().getAttribute('aria-checked')).toBe('false')
    expect(drawn(tick())).toBe(false)
    await userEvent.keyboard('{Enter}')
    expect(tick().getAttribute('aria-checked')).toBe('true')
    expect(drawn(tick())).toBe(true)
    await userEvent.keyboard(' ')
    expect(tick().getAttribute('aria-checked')).toBe('false')
    expect(tick()).toBe(document.activeElement)
  })

  it('chooses one of a named group and stays open', async () => {
    const onSort = vi.fn()
    render(<View onSort={onSort} />)
    await userEvent.click(screen.getByRole('button', { name: 'view' }))
    const group = await screen.findByRole('group', { name: 'Sort by' })
    expect(group.contains(radio('Name'))).toBe(true)
    expect(screen.queryByRole('menuitemradio', { checked: true })).toBeNull()
    await userEvent.click(radio('Size'))
    expect(radio('Size').getAttribute('aria-checked')).toBe('true')
    expect(drawn(radio('Size'))).toBe(true)
    await userEvent.click(radio('Name'))
    expect(screen.getAllByRole('menuitemradio', { checked: true })).toEqual([radio('Name')])
    expect(onSort).toHaveBeenCalledTimes(2)
    // It is chosen already, and a disabled one cannot be.
    await userEvent.click(radio('Name'))
    await userEvent.click(radio('Date'))
    expect(onSort).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('menu')).toBeTruthy()
  })

  it('makes room for marks on every row, and on none without marks', async () => {
    render(<View />)
    await userEvent.click(screen.getByRole('button', { name: 'view' }))
    const menu = await screen.findByRole('menu')
    const rows = [...menu.querySelectorAll('.dz-menu-item')]
    expect(rows).toHaveLength(5)
    expect(rows.every((row) => row.hasAttribute('data-indent'))).toBe(true)
  })

  it('has marks in a submenu, without making room in the menu around it', async () => {
    render(<View deep />)
    await openByKeyboard(screen.getByRole('button', { name: 'view' }))
    await focused(/More/)
    expect(screen.getByRole('menuitem', { name: 'More' }).hasAttribute('data-indent')).toBe(false)
    await userEvent.keyboard('{ArrowRight}')
    await focused(/Refresh/)
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(tick().getAttribute('aria-checked')).toBe('true')
  })

  it('says so when a choice has no options, and has none for a value it does not know', async () => {
    const change = { onValueChange: () => {} }
    setup(
      [
        { label: 'Branch', value: null, options: [], ...change },
        { label: 'Theme', value: 'gone', options: [{ value: 'ink', label: 'Ink' }], ...change },
      ],
      { open: true },
    )
    const group = await screen.findByRole('group', { name: 'Branch' })
    expect(group.textContent).toContain('No actions')
    expect(radio('Ink').getAttribute('aria-checked')).toBe('false')
  })
})
