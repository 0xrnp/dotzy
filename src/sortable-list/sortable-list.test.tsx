import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SortableList, type SortableListProps } from '.'
import { arrange, closest, type Lane, moveTo, namesOf } from './arrange'

const fruit = ['apple', 'fig', 'plum', 'quince']
const ROW = 40

const list = (props: Partial<SortableListProps<string>> = {}) => (
  <SortableList
    label="fruit"
    defaultValue={fruit}
    itemKey={(name) => name}
    itemLabel={(name) => name}
    {...props}
  />
)
const order = () => screen.getAllByRole('listitem').map((row) => row.textContent)
const handle = (name: string) => screen.getByRole('button', { name: `Move ${name}` })
const spoken = () => document.querySelector('[aria-live]')?.textContent
const shift = (name: string) =>
  handle(name).closest<HTMLElement>('li')?.style.getPropertyValue('translate')

const pointer = (type: string, y: number, rest: PointerEventInit = {}) =>
  new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    isPrimary: true,
    pointerType: 'mouse',
    clientX: 10,
    clientY: y,
    ...rest,
  })
const press = (name: string, y: number, rest?: PointerEventInit) =>
  act(() => handle(name).dispatchEvent(pointer('pointerdown', y, rest)))
const move = (y: number, rest?: PointerEventInit) =>
  act(() => window.dispatchEvent(pointer('pointermove', y, rest)))
const release = (y: number) => act(() => window.dispatchEvent(pointer('pointerup', y)))

beforeEach(() => {
  // The test browser lays nothing out: every row is 40 high, one below the other.
  const topOf = (element: HTMLElement) =>
    element.dataset.sortRow === undefined
      ? 0
      : [...(element.parentElement?.children ?? [])].indexOf(element) * ROW
  const highOf = (element: HTMLElement) => (element.dataset.sortRow === undefined ? 4 * ROW : ROW)
  const layout = vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get')
  layout.mockImplementation(function (this: HTMLElement) {
    return topOf(this)
  })
  for (const name of ['offsetHeight', 'clientHeight'] as const) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return highOf(this)
    })
  }
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(200)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200)
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return new DOMRect(0, topOf(this), 200, highOf(this))
  })
})
afterEach(() => vi.restoreAllMocks())

describe('arrange', () => {
  const row = (key: string, top: number, height: number) => ({
    key,
    left: 0,
    top,
    width: 90,
    height,
  })
  const lane = (key: string, left: number, rows: Lane['rows']): Lane => ({
    key,
    left,
    top: 0,
    width: 90,
    height: 200,
    start: 0,
    gap: 10,
    rows: rows.map((one) => ({ ...one, left })),
  })
  const lanes = [
    lane('a', 0, [row('one', 0, 20), row('two', 30, 50), row('three', 90, 20)]),
    lane('b', 100, [row('four', 0, 20)]),
    lane('c', 200, []),
  ]

  it('closes the gap and opens another, whatever the heights', () => {
    const { tops, slot } = arrange(lanes, 'one', { list: 'a', index: 1 })
    expect([...tops]).toEqual([
      ['two', 0],
      ['three', 90],
      ['four', 0],
    ])
    expect(slot).toMatchObject({ top: 60, height: 20, left: 0 })
  })

  it('makes room in another list, also in an empty one', () => {
    expect(arrange(lanes, 'two', { list: 'b', index: 0 }).tops.get('four')).toBe(60)
    expect(arrange(lanes, 'two', { list: 'b', index: 0 }).tops.get('three')).toBe(30)
    expect(arrange(lanes, 'two', { list: 'c', index: 5 }).slot).toMatchObject({ left: 200, top: 0 })
  })

  it('finds the closest place, and leaves out lists that take no more', () => {
    const over = { left: 95, top: 25, width: 90, height: 20 }
    expect(closest(lanes, 'one', over, () => true)).toEqual({ list: 'b', index: 1 })
    expect(closest(lanes, 'one', over, (key) => key !== 'b')?.list).toBe('a')
    expect(closest(lanes, 'one', over, () => false)).toBeNull()
  })

  it('moves one row and keeps the rest in order', () => {
    expect(moveTo([1, 2, 3, 4], 0, 2)).toEqual([2, 3, 1, 4])
    expect(moveTo([1, 2, 3, 4], 3, 0)).toEqual([4, 1, 2, 3])
  })

  it('names rows with the same key apart', () => {
    expect(namesOf(['a', 'a', 'b'], (key) => key)).toEqual(['a', 'a 1', 'b'])
  })
})

describe('SortableList', () => {
  it('moves a row with keys, and says where it is', async () => {
    const onValueChange = vi.fn()
    render(list({ onValueChange }))
    act(() => handle('apple').focus())
    await userEvent.keyboard(' ')
    expect(spoken()).toBe('apple picked up, 1 of 4')
    expect(handle('apple').getAttribute('aria-pressed')).toBe('true')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(spoken()).toBe('3 of 4')
    // The rows make room, and nothing has changed yet.
    expect(['apple', 'fig', 'plum', 'quince'].map(shift)).toEqual([
      '0px 80px',
      '0px -40px',
      '0px -40px',
      '',
    ])
    expect(order()).toEqual(fruit)
    expect(onValueChange).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(order()).toEqual(['fig', 'plum', 'apple', 'quince'])
    expect(spoken()).toBe('apple put down, 3 of 4')
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(['fig', 'plum', 'apple', 'quince'], {
      from: 0,
      to: 2,
    })
    expect(document.activeElement).toBe(handle('apple'))
  })

  it('stops at both ends, and goes there with Home and End', async () => {
    render(list())
    act(() => handle('fig').focus())
    await userEvent.keyboard(' {End}{ArrowDown}')
    expect(spoken()).toBe('4 of 4')
    await userEvent.keyboard('{Home}{ArrowUp} ')
    expect(order()).toEqual(['fig', 'apple', 'plum', 'quince'])
  })

  it('puts a row back with Escape, and keeps that key from a dialog around it', async () => {
    const outside = vi.fn()
    const onValueChange = vi.fn()
    addEventListener('keydown', outside)
    render(list({ onValueChange }))
    act(() => handle('apple').focus())
    await userEvent.keyboard(' {ArrowDown}')
    outside.mockClear()
    await userEvent.keyboard('{Escape}')
    expect(outside).not.toHaveBeenCalled()
    expect(order()).toEqual(fruit)
    expect(onValueChange).not.toHaveBeenCalled()
    expect(spoken()).toBe('apple is where it was, 1 of 4')
    expect(shift('fig')).toBe('')
    await userEvent.keyboard('{Escape}')
    expect(outside).toHaveBeenCalledTimes(1)
    removeEventListener('keydown', outside)
  })

  it('leaves keys with Ctrl, Alt or Cmd to the browser', async () => {
    render(list())
    act(() => handle('apple').focus())
    await userEvent.keyboard(' ')
    expect(fireEvent.keyDown(handle('apple'), { key: 'ArrowDown', altKey: true })).toBe(true)
    expect(spoken()).toBe('apple picked up, 1 of 4')
  })

  it('has buttons for someone who can press but not drag', async () => {
    render(list())
    await userEvent.click(handle('plum'))
    await userEvent.click(screen.getByRole('button', { name: 'Up' }))
    expect(spoken()).toBe('2 of 4')
    // Going somewhere else puts it down.
    await userEvent.click(document.body)
    expect(order()).toEqual(['apple', 'plum', 'fig', 'quince'])
    expect(screen.queryByRole('button', { name: 'Up' })).toBeNull()
  })

  it('moves a row with a pointer', () => {
    const onValueChange = vi.fn()
    render(list({ onValueChange }))
    press('apple', 20)
    move(22)
    expect(spoken()).toBe('')
    move(105)
    expect(shift('apple')).toBe('0px 85px')
    expect(shift('fig')).toBe('0px -40px')
    expect(shift('quince')).toBe('')
    // Never out of the list.
    move(900)
    expect(shift('apple')).toBe('0px 120px')
    release(900)
    expect(order()).toEqual(['fig', 'plum', 'quince', 'apple'])
    expect(onValueChange).toHaveBeenCalledTimes(1)
    // The click after a drag does not pick it up again.
    fireEvent.click(handle('apple'))
    expect(handle('apple').getAttribute('aria-pressed')).toBe('false')
  })

  it('ends a drag with Escape, or when the browser takes the pointer', () => {
    render(list())
    press('apple', 20)
    move(105)
    act(() => {
      fireEvent.keyDown(document.body, { key: 'Escape' })
    })
    expect(spoken()).toBe('apple is where it was, 1 of 4')
    move(150)
    release(150)
    expect(order()).toEqual(fruit)
    press('apple', 20)
    move(105)
    act(() => window.dispatchEvent(pointer('pointercancel', 105)))
    expect(order()).toEqual(fruit)
  })

  it('ignores other buttons and a second finger', () => {
    render(list())
    press('apple', 20, { button: 2 })
    move(105)
    expect(shift('apple')).toBe('')
    press('apple', 20)
    move(105)
    move(20, { pointerId: 2 })
    expect(shift('apple')).toBe('0px 85px')
    release(105)
  })

  it('goes back when the page does not take the new order', async () => {
    const onValueChange = vi.fn()
    render(list({ value: fruit, onValueChange }))
    act(() => handle('apple').focus())
    await userEvent.keyboard(' {ArrowDown} ')
    expect(onValueChange).toHaveBeenCalledTimes(1)
    expect(order()).toEqual(fruit)
    expect(spoken()).toBe('apple is where it was, 1 of 4')
    expect(shift('fig')).toBe('')
  })

  it('goes on when other rows come and go, and lets go of a row that is gone', async () => {
    const onValueChange = vi.fn()
    const { rerender } = render(list({ value: fruit, onValueChange }))
    act(() => handle('apple').focus())
    await userEvent.keyboard(' {End}')
    rerender(list({ value: ['kiwi', 'apple', 'fig'], onValueChange }))
    await userEvent.keyboard(' ')
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(['kiwi', 'fig', 'apple'], {
      from: 1,
      to: 2,
    })
    await userEvent.keyboard(' ')
    rerender(list({ value: ['kiwi', 'fig'], onValueChange }))
    expect(order()).toEqual(['kiwi', 'fig'])
    expect(document.querySelector('[data-sorting]')).toBeNull()
  })

  it('can be disabled, and be empty', async () => {
    const { rerender } = render(list({ disabled: true }))
    expect(handle('fig')).toHaveProperty('disabled', true)
    press('fig', 60)
    move(140)
    expect(shift('fig')).toBe('')
    rerender(list({ value: [], emptyText: 'no fruit' }))
    expect(screen.getByText('no fruit')).toBeTruthy()
  })
})
