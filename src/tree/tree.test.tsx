import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Tree, type TreeItem, type TreeProps } from '.'

const items: TreeItem[] = [
  {
    id: 'fruit',
    label: 'Fruit',
    children: [
      { id: 'apple', label: 'Apple' },
      {
        id: 'berries',
        label: 'Berries',
        children: [
          { id: 'blackberry', label: 'Blackberry' },
          { id: 'blueberry', label: 'Blueberry' },
        ],
      },
      { id: 'banana', label: 'Banana', disabled: true },
    ],
  },
  { id: 'grain', label: 'Grain', children: [{ id: 'oats', label: 'Oats' }] },
  { id: 'water', label: 'Water' },
]
const tree = (props: Partial<TreeProps> = {}) => <Tree label="food" items={items} {...props} />
const names = () =>
  screen.getAllByRole('treeitem').map((item) => item.textContent?.replace('›', ''))
const item = (name: string) => screen.getByRole('treeitem', { name })
const here = () => document.activeElement?.textContent?.replace('›', '')
const press = (keys: string) => userEvent.keyboard(keys)

describe('Tree', () => {
  it('says where every item is', () => {
    render(tree({ defaultExpanded: ['fruit', 'berries'], defaultSelected: 'blueberry' }))
    expect(screen.getByRole('tree', { name: 'food' })).toBeTruthy()
    const blueberry = item('Blueberry')
    expect(blueberry.getAttribute('aria-level')).toBe('3')
    expect(blueberry.getAttribute('aria-posinset')).toBe('2')
    expect(blueberry.getAttribute('aria-setsize')).toBe('2')
    expect(blueberry.getAttribute('aria-selected')).toBe('true')
    expect(blueberry.getAttribute('aria-expanded')).toBeNull()
    expect(item('Grain').getAttribute('aria-expanded')).toBe('false')
  })

  it('has one stop for Tab, at the selected item', async () => {
    render(tree({ defaultExpanded: ['fruit'], defaultSelected: 'apple' }))
    await userEvent.tab()
    expect(here()).toBe('Apple')
    await press('{ArrowDown}')
    expect(here()).toBe('Berries')
    await userEvent.tab()
    expect(document.activeElement).toBe(document.body)
    await userEvent.tab({ shift: true })
    expect(here()).toBe('Berries')
  })

  it('walks up and down what can be seen, and stops at the ends', async () => {
    render(tree({ defaultExpanded: ['fruit'] }))
    await userEvent.tab()
    await press('{ArrowUp}')
    expect(here()).toBe('Fruit')
    await press('{ArrowDown>3/}')
    expect(here()).toBe('Banana')
    await press('{End}')
    expect(here()).toBe('Water')
    await press('{ArrowDown}')
    expect(here()).toBe('Water')
    await press('{Home}')
    expect(here()).toBe('Fruit')
  })

  it('opens and enters to the right, closes and leaves to the left', async () => {
    const onExpandedChange = vi.fn()
    render(tree({ onExpandedChange }))
    await userEvent.tab()
    await press('{ArrowRight}')
    expect(names()).toContain('Berries')
    expect(here()).toBe('Fruit')
    await press('{ArrowRight}')
    expect(here()).toBe('Apple')
    // Nothing to open here.
    await press('{ArrowRight}')
    expect(here()).toBe('Apple')
    await press('{ArrowLeft}')
    expect(here()).toBe('Fruit')
    await press('{ArrowLeft}')
    expect(names()).toEqual(['Fruit', 'Grain', 'Water'])
    expect(onExpandedChange.mock.calls).toEqual([[['fruit']], [[]]])
  })

  it('opens every item beside this one with *', async () => {
    render(tree())
    await userEvent.tab()
    await press('*')
    expect(names()).toEqual(['Fruit', 'Apple', 'Berries', 'Banana', 'Grain', 'Oats', 'Water'])
  })

  it('jumps to what is typed, and round again from the end', async () => {
    render(tree({ defaultExpanded: ['fruit', 'berries'] }))
    await userEvent.tab()
    await press('blu')
    expect(here()).toBe('Blueberry')
    await new Promise((resolve) => setTimeout(resolve, 650))
    await press('f')
    expect(here()).toBe('Fruit')
    await new Promise((resolve) => setTimeout(resolve, 650))
    // One letter again and again goes through all that start with it.
    await press('b')
    expect(here()).toBe('Berries')
    await press('b')
    expect(here()).toBe('Blackberry')
  })

  it('selects with Enter, Space and a press, but not what is disabled', async () => {
    const onSelect = vi.fn()
    render(tree({ onSelect, defaultExpanded: ['fruit'] }))
    await userEvent.tab()
    await press('{ArrowDown}{Enter}')
    expect(onSelect).toHaveBeenLastCalledWith('apple', expect.objectContaining({ id: 'apple' }))
    await press('{ArrowDown} ')
    expect(onSelect).toHaveBeenLastCalledWith('berries', expect.anything())
    await userEvent.click(item('Water'))
    expect(item('Water').getAttribute('aria-selected')).toBe('true')
    await userEvent.click(item('Banana'))
    expect(onSelect).toHaveBeenCalledTimes(3)
    expect(item('Banana').getAttribute('aria-disabled')).toBe('true')
  })

  it('opens by its arrow without selecting', async () => {
    const onSelect = vi.fn()
    render(tree({ onSelect }))
    const arrow = item('Fruit').querySelector('.dz-tree-toggle')
    if (arrow) await userEvent.click(arrow)
    expect(names()).toContain('Apple')
    expect(onSelect).not.toHaveBeenCalled()
  })

  it('leaves controlled state to its owner', async () => {
    const onSelect = vi.fn()
    render(tree({ selected: 'water', expanded: [], onSelect }))
    await userEvent.click(item('Grain'))
    expect(onSelect).toHaveBeenCalled()
    expect(item('Water').getAttribute('aria-selected')).toBe('true')
    await press('{ArrowRight}')
    expect(names()).toHaveLength(3)
  })

  it('lights the way to the selected item', () => {
    render(tree({ defaultExpanded: ['fruit', 'berries'], defaultSelected: 'blueberry' }))
    const lit = (name: string) =>
      [...item(name).querySelectorAll('[data-up]')].map((rail) => rail.getAttribute('data-up'))
    expect(lit('Apple')).toEqual(['lit'])
    expect(lit('Blueberry')).toEqual(['line', 'lit'])
    expect(lit('Banana')).toEqual(['line'])
  })
})

describe('Tree that loads', () => {
  const lazy: TreeItem[] = [{ id: 'far', label: 'Far', lazy: true }]

  it('asks once, says it is loading, and shows what came', async () => {
    let answer = (_: TreeItem[]) => {}
    const loadChildren = vi.fn(() => new Promise<TreeItem[]>((done) => (answer = done)))
    render(tree({ items: lazy, loadChildren }))
    expect(loadChildren).not.toHaveBeenCalled()
    await userEvent.tab()
    await press('{ArrowRight}')
    expect(screen.getByRole('status').textContent).toBe('Loading')
    await press('{ArrowLeft}{ArrowRight}')
    expect(loadChildren).toHaveBeenCalledTimes(1)
    await act(async () => answer([{ id: 'near', label: 'Near' }]))
    expect(names()).toEqual(['Far', 'Near'])
    expect(screen.getByRole('status').textContent).toBe('')
    expect(here()).toBe('Far')
  })

  it('says when it failed and tries again from the keyboard', async () => {
    const error = new Error('no answer')
    const onLoadError = vi.fn()
    const loadChildren = vi
      .fn<() => Promise<TreeItem[]>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValueOnce([{ id: 'near', label: 'Near' }])
    render(tree({ items: lazy, loadChildren, onLoadError, defaultExpanded: ['far'] }))
    await screen.findByRole('treeitem', { name: 'Could not load. Try again' })
    expect(onLoadError).toHaveBeenCalledWith(error, lazy[0])
    await userEvent.tab()
    await press('{ArrowDown}{Enter}')
    await waitFor(() => expect(names()).toEqual(['Far', 'Near']))
    expect(here()).toBe('Far')
  })

  it('aborts when it is removed', async () => {
    const signals: AbortSignal[] = []
    const { unmount } = render(
      tree({
        items: lazy,
        defaultExpanded: ['far'],
        loadChildren: (_, signal) => {
          signals.push(signal)
          return new Promise(() => {})
        },
      }),
    )
    expect(signals[0]?.aborted).toBe(false)
    unmount()
    expect(signals[0]?.aborted).toBe(true)
  })

  it('says when there is nothing', () => {
    render(tree({ items: [], emptyText: 'no files' }))
    expect(screen.getByText('no files')).toBeTruthy()
  })
})

it('opens to the left on a page that reads from right to left', async () => {
  render(<div dir="rtl">{tree()}</div>)
  // The test browser does not work out the direction by itself.
  screen.getByRole('tree').style.direction = 'rtl'
  await userEvent.tab()
  await press('{ArrowRight}')
  expect(item('Fruit').getAttribute('aria-expanded')).toBe('false')
  await press('{ArrowLeft}')
  expect(item('Fruit').getAttribute('aria-expanded')).toBe('true')
  await press('{ArrowLeft}')
  expect(here()).toBe('Apple')
  await press('{ArrowRight}')
  expect(here()).toBe('Fruit')
})
