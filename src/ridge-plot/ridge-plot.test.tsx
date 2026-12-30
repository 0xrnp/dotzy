import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RidgePlot, type RidgePlotProps } from '.'
import { footOf, heightAt, readRidges, roomFor, rowAt, widthOf } from './curves'

const curves = [
  { label: 'Mon', curve: [0, 4, 1] },
  { label: 'Tue', curve: [2, null, 8] },
  { label: 'Wed', curve: [] },
]
const chart = (props: Partial<RidgePlotProps> = {}) => (
  <RidgePlot label="visits" rows={curves} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'visits' })
const reading = () => slider().getAttribute('aria-valuetext')
const heights = (model: ReturnType<typeof readRidges>, row: number, ...at: number[]) =>
  at.map((share) => heightAt(model.rows[row]?.heights ?? new Float32Array(1), share))

afterEach(() => vi.restoreAllMocks())

describe('single values', () => {
  it('chooses the width of the bell by the rule of Silverman', () => {
    // The middle half is 2 wide, which is less than 1.34 deviations: 0.9 * 2 / 1.34 * 5^-0.2.
    expect(widthOf(Float64Array.of(1, 2, 3, 4, 5))).toBeCloseTo(0.9736, 3)
    // More than half are the same, so only the deviation says something: 0.9 * 0.8944 * 5^-0.2.
    expect(widthOf(Float64Array.of(1, 1, 1, 1, 3))).toBeCloseTo(0.5834, 3)
    expect(widthOf(Float64Array.of(7))).toBe(0)
  })

  it('draws the bell of one value, with the shares under it', () => {
    const model = readRidges([{ label: 'a', values: [0] }], [-5, 5], 1)
    const [top = 0, one = 0, two = 0] = heights(model, 0, 0.5, 0.6, 0.7)
    expect(top).toBeCloseTo(1, 2)
    expect(one).toBeCloseTo(Math.exp(-0.5), 2)
    expect(two).toBeCloseTo(Math.exp(-2), 2)
    const right = model.stops.findIndex(({ from }) => from === 0)
    expect(model.stops[right]?.to).toBe(0.5)
    expect(model.rows[0]?.reads[right]).toBeCloseTo(0.1915, 3)
  })

  it('adds the bells of two values up', () => {
    const model = readRidges([{ label: 'a', values: [2, 0] }], [-4, 6], 1)
    const [at = 1, between = 0] = heights(model, 0, 0.4, 0.5)
    // Twice 0.2420 in the middle, and 0.3989 + 0.0540 at each of them.
    expect(between / at).toBeCloseTo(1.0685, 2)
  })

  it('shows all of every row, on one scale', () => {
    const model = readRidges(
      [
        { label: 'narrow', values: [9, 10, 10, 10, 11, Number.NaN, null] },
        { label: 'wide', values: [0, 5, 10, 15, 20] },
        { label: 'none', values: [Number.POSITIVE_INFINITY] },
      ],
      undefined,
      undefined,
    )
    for (const { reads } of model.rows.slice(0, 2))
      expect(reads.reduce<number>((sum, share) => sum + (share ?? 0), 0)).toBeCloseTo(1, 1)
    const tops = model.rows.map(({ heights: all }) => Math.max(...all))
    expect(tops[0]).toBeCloseTo(1)
    expect(tops[1]).toBeLessThan(0.5)
    expect(model.rows.map(({ count, median }) => [count, median])).toEqual([
      [5, 10],
      [5, 10],
      [null, null],
    ])
  })

  it('copes with values that are all the same, and with a bell too narrow to see', () => {
    const same = readRidges([{ label: 'a', values: [3, 3, 3] }], undefined, undefined)
    expect(same.rows[0]?.peak).toBeCloseTo(3, 1)
    const thin = readRidges([{ label: 'a', values: [50] }], [0, 100], 1e-9)
    expect(Math.max(...(thin.rows[0]?.heights ?? []))).toBeCloseTo(1)
    expect(thin.rows[0]?.reads.reduce<number>((sum, n) => sum + (n ?? 0), 0)).toBeCloseTo(1, 2)
  })

  it('reads a million values quickly', () => {
    const rows = Array.from({ length: 100 }, (_, i) => ({
      label: String(i),
      values: Array.from({ length: 10_000 }, (_, k) => (k * 7919) % (1000 + i)),
    }))
    const start = performance.now()
    readRidges(rows, undefined, undefined)
    expect(performance.now() - start).toBeLessThan(3000)
  })
})

describe('curves', () => {
  it('go through their numbers, from the lowest, and have gaps', () => {
    const model = readRidges(
      [
        { label: 'a', curve: [-2, 0, 2] },
        { label: 'b', curve: [1, null, 0] },
      ],
      undefined,
      undefined,
    )
    expect(heights(model, 0, 0, 0.5, 1)).toEqual([0, 0.5, 1])
    expect(heights(model, 1, 0, 1)).toEqual([0.75, 0.5])
    expect(heights(model, 1, 0.5, 0.75)).toEqual([Number.NaN, Number.NaN])
    // One number alone is wide enough for a dot.
    expect(heights(model, 1, 0.996)).toEqual([0.5])
  })

  it('keep a peak that is one number wide among 10,000', () => {
    const curve = Array.from({ length: 10_000 }, (_, i) => (i === 6_001 ? 50 : 1))
    const model = readRidges([{ label: 'a', curve }], undefined, undefined)
    expect(Math.max(...(model.rows[0]?.heights ?? []))).toBe(1)
    expect(model.rows[0]?.peak).toBe(6_001)
  })
})

it('finds the row that is seen at a place, and not one that is hidden', () => {
  const { rows } = readRidges(
    [
      { label: 'back', curve: [1, 1] },
      { label: 'front', curve: [10, 0] },
    ],
    undefined,
    undefined,
  )
  const room = roomFor(2, 2, 90)
  expect([footOf(0, 2, room), footOf(1, 2, room), room.rise]).toEqual([60, 90, 60])
  // At the left the front one reaches over the one behind it.
  expect(rowAt(rows, room, 0, 58)).toBe(1)
  expect(rowAt(rows, room, 1, 58)).toBe(0)
  expect(rowAt(rows, room, 0, 5)).toBe(0)
})

describe('RidgePlot', () => {
  it('goes from row to row, and then along one', async () => {
    render(chart({ range: [8, 10], format: (hour) => `${hour}:00` }))
    await userEvent.tab()
    expect(document.activeElement).toBe(slider())
    expect(reading()).toBe('Mon: most at 9:00')
    await userEvent.keyboard('{ArrowDown}')
    expect(reading()).toBe('Tue: most at 10:00')
    await userEvent.keyboard('{ArrowRight}')
    expect(reading()).toBe('Tue, 8:00: value 2')
    await userEvent.keyboard('{ArrowRight}')
    expect(reading()).toBe('Tue, 9:00: no value')
    await userEvent.keyboard('{ArrowUp}{End}{ArrowRight}')
    expect(reading()).toBe('Mon, 10:00: value 1')
    await userEvent.keyboard('{Home}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(reading()).toBe('Wed: no value')
  })

  it('says how many values there are, and the share of a stretch', async () => {
    render(chart({ rows: [{ label: 'Mon', values: [0] }], range: [-5, 5], bandwidth: 1 }))
    await userEvent.tab()
    expect(reading()).toBe('Mon: most at 0, median 0, values 1')
    // The first stretch right of the middle.
    fireEvent.change(slider(), { target: { value: '11' } })
    expect(reading()).toMatch(/^Mon, 0 to 0.5: share 19.1%$/)
  })

  it('reads what is under the pointer', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 300, 140),
    )
    render(chart())
    const plot = slider().closest('label') as Element
    fireEvent.pointerMove(plot, { clientX: 299, clientY: 100 })
    expect(reading()).toMatch(/^Tue, 2/)
  })

  it('has the same numbers in a table', async () => {
    render(chart({ formatValue: (value) => `${value} k` }))
    const table = await waitFor(() => screen.getByRole('table', { name: 'visits' }))
    const cells = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells).toEqual([
      ['Name', 'most at', '0', '1', '2'],
      ['Mon', '1', '0 k', '4 k', '1 k'],
      ['Tue', '2', '2 k', 'no value', '8 k'],
      ['Wed', 'no value', 'no value', 'no value', 'no value'],
    ])
  })

  it('draws the first hundred, and says how many are left out', () => {
    render(chart({ rows: Array.from({ length: 1300 }, () => ({ label: 'a', curve: [1, 2] })) }))
    expect(screen.getByText('1,200 more are not drawn.')).toBeTruthy()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(chart({ rows: [{ label: 'a', values: [] }], emptyText: 'none' }))
    expect(screen.getByText('none')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(chart({ rows: [], emptyText: 'none', loading: true }))
    expect(screen.queryByText('none')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

it('names no peak for values that are all outside of the range, and still counts them', () => {
  const rows = [
    { label: 'far', values: [500, 520] },
    { label: 'near', values: [40, 60] },
  ]
  const model = readRidges(rows, [0, 100], undefined)
  expect(model.rows.map(({ peak, count }) => [peak === null, count])).toEqual([
    [true, 2],
    [false, 2],
  ])
  expect(readRidges(rows.slice(0, 1), [0, 100], undefined).empty).toBe(false)
})
