import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Heatmap, type HeatmapProps } from '.'

const heatmap = (props: Partial<HeatmapProps> = {}) => (
  <Heatmap
    label="orders"
    rows={['Mon', 'Tue']}
    columns={['09', '10', '11']}
    values={[
      [4, 100, 0],
      [Number.NaN, 25],
    ]}
    {...props}
  />
)
const slider = () => screen.getByRole('slider', { name: 'orders' })
const reading = () => slider().getAttribute('aria-valuetext')
const cell = (name: string) => screen.getAllByRole('cell', { name })[0] as Element
const share = (name: string) =>
  cell(name)
    .querySelector<HTMLElement>('.dz-heatmap-mark')
    ?.style.getPropertyValue('--dz-heatmap-share')

describe('Heatmap', () => {
  it('is a table with a name for every row, column and value', () => {
    render(heatmap({ format: (value) => `${value} orders` }))
    const table = screen.getByRole('table', { name: 'orders' })
    const text = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((one) => one.textContent))
    expect(text).toEqual([
      ['', '09', '10', '11'],
      ['Mon', '4 orders', '100 orders', '0 orders'],
      ['Tue', 'no value', '25 orders', 'no value'],
    ])
  })

  it('has marks whose area follows the value, a dot for nothing and none for a missing one', () => {
    render(heatmap())
    expect(share('100')).toBe('1.000')
    expect(share('25')).toBe('0.500')
    expect(cell('0').querySelector('[data-none]')).toBeTruthy()
    expect(cell('no value').querySelector('.dz-heatmap-mark')).toBeNull()
  })

  it('can share its scale with another one', () => {
    render(heatmap({ max: 400 }))
    expect(share('100')).toBe('0.500')
  })

  it('finds its own scale when it is given one that is not a number', () => {
    render(heatmap({ max: Number.NaN }))
    expect(share('100')).toBe('1.000')
    expect(share('25')).toBe('0.500')
  })

  it('leaves keys with Ctrl, Alt or Cmd to the browser', async () => {
    render(heatmap())
    await userEvent.tab()
    for (const held of ['ctrlKey', 'altKey', 'metaKey']) {
      // Not prevented, so the browser still gets it.
      expect(fireEvent.keyDown(slider(), { key: 'ArrowRight', [held]: true })).toBe(true)
    }
    expect(reading()).toBe('Mon, 09: 4')
  })

  it('goes to every place with the arrow keys, and stops at the edges', async () => {
    render(heatmap())
    await userEvent.tab()
    expect(reading()).toBe('Mon, 09: 4')
    await userEvent.keyboard('{ArrowRight}{ArrowDown}')
    expect(reading()).toBe('Tue, 10: 25')
    await userEvent.keyboard('{ArrowDown}{End}')
    expect(reading()).toBe('Tue, 11: no value')
    await userEvent.keyboard('{Home}{ArrowUp}{ArrowUp}')
    expect(reading()).toBe('Mon, 09: 4')
  })

  it('also moves when assistive technology changes the value', () => {
    render(heatmap())
    fireEvent.change(slider(), { target: { value: '4' } })
    expect(reading()).toBe('Tue, 10: 25')
  })

  it('reads out what the pointer is on, and the most when it leaves', async () => {
    render(heatmap())
    expect(screen.getByText('Most: Mon, 10, 100')).toBeTruthy()
    await userEvent.hover(cell('25'))
    expect(screen.getByText('Tue, 10: 25')).toBeTruthy()
    await userEvent.unhover(screen.getByRole('table'))
    expect(screen.getByText('Most: Mon, 10, 100')).toBeTruthy()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(heatmap({ values: [], emptyText: 'no orders' }))
    expect(screen.getByText('no orders')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(heatmap({ values: [], emptyText: 'no orders', loading: true }))
    expect(screen.queryByText('no orders')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
    rerender(heatmap({ loading: true }))
    expect(screen.getByRole('table')).toBeTruthy()
  })
})
