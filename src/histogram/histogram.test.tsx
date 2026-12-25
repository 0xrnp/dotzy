import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Histogram, type HistogramProps } from '.'
import { percentile, readBins } from './bins'

const counts = (values: readonly number[], bins?: number) =>
  readBins(values, [], bins)?.bins.map(({ from, count }) => [from, count])
const histogram = (props: Partial<HistogramProps> = {}) => (
  <Histogram label="times" values={[1, 12, 13, 24, 25, 26, 37, 39.5]} bins={4} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'times' })
const reading = () => slider().getAttribute('aria-valuetext')

describe('percentile', () => {
  it('lies between the two closest values', () => {
    expect(percentile([10, 20, 30, 40], 50)).toBe(25)
    expect(percentile([10, 20, 30, 40], 0)).toBe(10)
    expect(percentile([10, 20, 30, 40], 100)).toBe(40)
    expect(percentile([7], 99)).toBe(7)
  })
})

describe('readBins', () => {
  it('starts bars at round numbers and counts every value once', () => {
    expect(counts([1, 12, 13, 24, 25, 26, 37, 39.5], 4)).toEqual([
      [0, 1],
      [10, 2],
      [20, 3],
      [30, 2],
    ])
  })

  it('does not give the largest value a bar of its own for standing on an edge', () => {
    expect(counts([0.5, 10, 20, 30, 40], 4)).toEqual([
      [0, 1],
      [10, 1],
      [20, 1],
      [30, 2],
    ])
  })

  it('has a bar for each number when the values are small and whole', () => {
    const model = readBins([0, 1, 1, 2, 4], [50], undefined)
    expect(model?.whole).toBe(true)
    expect(model?.bins.map(({ from, count }) => [from, count])).toEqual([
      [0, 1],
      [1, 2],
      [2, 1],
      [3, 0],
      [4, 1],
    ])
    // In the middle of the second bar.
    expect(model?.toX(1)).toBeCloseTo(0.3)
  })

  it('puts what is far out in one open bar, so the rest can be seen', () => {
    const values = [...Array.from({ length: 995 }, (_, i) => i / 10), 9000, 30_000]
    const model = readBins(values, [], undefined)
    const tail = model?.bins.at(-1)
    expect(tail).toMatchObject({ open: true, count: 2, to: 30_000 })
    expect(model?.bins.length).toBeGreaterThan(5)
    expect(model?.bins.reduce((sum, { count }) => sum + count, 0)).toBe(997)
    expect(model?.toX(30_000)).toBeLessThan(1)
  })

  it('takes one value, equal values, and leaves out what is not a number', () => {
    expect(counts([5])).toHaveLength(1)
    expect(counts([0.3, 0.3, 0.3])?.reduce((sum, [, n]) => sum + (n ?? 0), 0)).toBe(3)
    expect(readBins([Number.NaN, Number.POSITIVE_INFINITY], [], undefined)).toBeNull()
    expect(readBins([Number.NaN, 4, 5], [], undefined)?.count).toBe(2)
  })

  it('tells apart large numbers that lie close together, such as times in milliseconds', () => {
    const first = 1_766_600_000_001
    const values = Array.from({ length: 300 }, (_, i) => first + (i % 30))
    const model = readBins(values, [], 6)
    expect(model?.bins.map(({ from, count }) => [from - first, count])).toEqual([
      [-1, 40],
      [4, 50],
      [9, 50],
      [14, 50],
      [19, 50],
      [24, 60],
    ])
    expect(model?.bins.at(-1)?.to).toBe(first + 29)
  })

  it('has edges without the noise of fractions, large or small', () => {
    const edges = (values: number[]) =>
      readBins(values, [], 5)?.bins.flatMap(({ from, to }) => [String(from), String(to)])
    expect(edges([1e6, 1e6 + 0.5])).toContain('1000000.3')
    expect(edges([0, 5e-15])).toContain('3e-15')
    expect(edges([0.1, 0.6])).toContain('0.3')
  })

  it('never makes more bars than fit, whatever is asked', () => {
    const values = Array.from({ length: 1000 }, (_, i) => i / 7)
    expect(counts(values, 1e9)?.length).toBeLessThan(450)
    expect(counts(values, Number.NaN)?.length).toBeGreaterThan(4)
    expect(counts(values, 0)?.length).toBeGreaterThan(4)
  })

  it('reads 200,000 values without a wait', () => {
    const values = Array.from({ length: 200_000 }, (_, i) => (i * 7919) % 100_003)
    const start = performance.now()
    expect(readBins(values, [50, 95, 99], undefined)?.count).toBe(200_000)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})

describe('Histogram', () => {
  it('names the percentiles and their values', () => {
    render(histogram({ percentiles: [50, 50, 95], format: (value) => `${value.toFixed(1)} ms` }))
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'p50 24.5 ms',
      'p95 38.6 ms',
    ])
  })

  it('reads every bar out with the keyboard', async () => {
    render(histogram())
    await userEvent.tab()
    expect(reading()).toBe('0 to 10: 1, 12.5%. 12.5% up to here')
    fireEvent.change(slider(), { target: { value: '2' } })
    expect(reading()).toBe('20 to 30: 3, 37.5%. 75% up to here')
    expect(screen.getByText('75% up to here')).toBeTruthy()
    await userEvent.tab()
    expect(screen.queryByText('75% up to here')).toBeNull()
  })

  it('has its bars in a table', () => {
    render(histogram())
    const rows = within(screen.getByRole('table', { name: 'times' }))
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(rows.slice(0, 3)).toEqual([
      ['Values', 'Count', 'Share'],
      ['0 to 10', '1', '12.5%'],
      ['10 to 20', '2', '25%'],
    ])
    expect(rows).toHaveLength(5)
  })

  it('can do without percentiles', () => {
    render(histogram({ percentiles: [] }))
    expect(screen.queryByRole('list')).toBeNull()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(histogram({ values: [], emptyText: 'no requests' }))
    expect(screen.getByText('no requests')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(histogram({ values: [], emptyText: 'no requests', loading: true }))
    expect(screen.queryByText('no requests')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
    rerender(histogram({ loading: true }))
    expect(slider()).toBeTruthy()
  })
})
