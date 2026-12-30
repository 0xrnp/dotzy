import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { BulletChart, type BulletChartProps, type BulletRow } from '.'
import { readGoals } from './goals'

const ranges = [{ label: 'poor', to: 50 }, { label: 'fair', to: 80 }, { label: 'good' }]
const rows: BulletRow[] = [
  { label: 'Sales', value: 60, target: 90, max: 100, ranges },
  {
    label: 'Waiting',
    value: 3,
    target: 4,
    ranges: [{ label: 'good', to: 3 }, { label: 'fair', to: 8 }, { label: 'poor' }],
    lessIsBetter: true,
    format: (value) => `${value} h`,
  },
  { label: 'Visits', value: null, target: 10 },
]
const chart = (props: Partial<BulletChartProps> = {}) => (
  <BulletChart label="goals" rows={rows} {...props} />
)
const cells = (name: string) =>
  within(screen.getByRole('row', { name: new RegExp(`^${name}`) }))
    .getAllByRole('cell')
    .map(({ textContent }) => textContent)
const one = (row: Partial<BulletRow>) => {
  const [goal] = readGoals([{ label: 'one', value: 1, ...row }], 'en')
  if (!goal) throw new Error('no goal')
  return goal
}

describe('BulletChart', () => {
  it('says the value, the target, how far it is, and the range', () => {
    render(chart())
    expect(cells('Sales')).toEqual(['60', '90', 'not met, 30 below', 'fair'])
    expect(cells('Waiting')).toEqual(['3 h', '4 h', 'met, 1 h below', 'good'])
    expect(cells('Visits')).toEqual(['no value', '10', '', ''])
  })

  it('is read row by row with the keyboard', async () => {
    render(chart())
    await userEvent.tab()
    const slider = screen.getByRole('slider', { name: 'goals' })
    expect(document.activeElement).toBe(slider)
    const said = () => slider.getAttribute('aria-valuetext')
    expect(said()).toBe('Sales: value 60, target 90, not met, 30 below, fair')
    fireEvent.keyDown(slider, { key: 'ArrowDown' })
    fireEvent.keyDown(slider, { key: 'ArrowDown' })
    fireEvent.keyDown(slider, { key: 'ArrowDown' })
    expect(said()).toBe('Visits: no value, target 10')
    act(() => slider.blur())
  })

  it('does not look like damage because a target is missed', () => {
    const { container, rerender } = render(chart())
    expect(container.querySelector('[data-signal]')).toBeNull()
    rerender(chart({ rows: [{ label: 'Cash', value: -4, target: 2, signal: 'failed' }] }))
    expect(container.querySelector('.dz-bullet-bar [data-signal="failed"]')).toBeTruthy()
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toContain('failed')
  })

  it('counts a value on the edge for the better range', () => {
    expect(one({ value: 80, ranges }).range).toBe('good')
    expect(one({ value: 50, ranges }).range).toBe('fair')
    expect(one({ value: 50, ranges, lessIsBetter: true }).range).toBe('poor')
    expect(one({ value: 900, ranges: [{ label: 'low', to: 5 }] }).range).toBe('low')
  })

  it('puts zero, less than zero and too much in their places', () => {
    expect(one({ value: 0, max: 10 }).bar).toEqual({ from: 0, to: 0 })
    expect(one({ value: -5, min: -10, max: 10 }).bar).toEqual({ from: 0.25, to: 0.5 })
    const much = one({ value: 14, target: 8, max: 10 })
    expect(much.bar).toEqual({ from: 0, to: 1 })
    expect(much.beyond).toBe('end')
    expect(much.above).toBe(6)
    render(chart({ rows: [{ label: 'Shops', value: 14, target: 8, max: 10 }] }))
    expect(cells('Shops')[0]).toBe('14, beyond the scale')
  })

  it('compares with a target of zero, and takes no noise for a miss', () => {
    expect(one({ value: 0, target: 0 })).toMatchObject({ met: true, above: 0 })
    expect(one({ value: 2, target: 0, lessIsBetter: true })).toMatchObject({ met: false, above: 2 })
    expect(one({ value: 0.1 + 0.2, target: 0.3, lessIsBetter: true }).met).toBe(true)
  })

  it('survives wrong numbers', () => {
    const wrong = one({
      value: Number.NaN,
      target: Number.POSITIVE_INFINITY,
      min: 5,
      max: 5,
      ranges: [
        { label: 'a', to: Number.NaN },
        { label: 'b', to: 7 },
        { label: 'c', to: 6 },
      ],
    })
    expect(wrong).toMatchObject({ value: null, target: null, met: null, bar: null })
    for (const { from, to } of wrong.spans) {
      expect(from).toBeGreaterThanOrEqual(0)
      expect(to).toBeGreaterThanOrEqual(from)
      expect(to).toBeLessThanOrEqual(1)
    }
    const huge = one({ value: 1e308, target: -1e308 })
    expect(huge.bar?.to).toBe(1)
  })

  it('explains the ranges once when all rows share them', () => {
    const { container, rerender } = render(chart())
    const legend = () =>
      [...container.querySelectorAll('.dz-plot-legend > li')].map((item) => item.textContent)
    expect(legend()).toEqual(['value', 'target', 'poor', 'fair', 'good'])
    rerender(chart({ rows: [...rows, { label: 'x', value: 1, ranges: [{ label: 'low' }] }] }))
    expect(legend()).toEqual(['value', 'target'])
  })

  it('says that it loads, that it is empty, and that some are left out', () => {
    const { rerender } = render(chart({ rows: [], loading: true }))
    expect(screen.getByRole('status').textContent).toBe('Loading')
    rerender(chart({ rows: [], emptyText: 'no goals yet' }))
    expect(screen.getByText('no goals yet')).toBeTruthy()
    const many = Array.from({ length: 5000 }, () => ({ label: 'same', value: 1, target: 2 }))
    rerender(chart({ rows: many }))
    expect(screen.getByText('4,800 more are not drawn.')).toBeTruthy()
    expect(screen.getAllByRole('row')).toHaveLength(201)
  })
})
