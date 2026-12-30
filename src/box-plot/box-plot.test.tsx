import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { BoxPlot, type BoxPlotGroup, type BoxPlotProps } from '.'
import { type BoxModel, dotsFor, readBoxes, readValues } from './boxes'

const five = (values: readonly (number | null | undefined)[]) => {
  const box = readValues(values)
  return box && [box.low, box.q1, box.median, box.q3, box.high]
}
const groups: BoxPlotGroup[] = [
  { label: 'Mumbai', values: [1, 2, 3, 4, 100] },
  { label: 'Oregon', min: 10, q1: 20, median: 30, q3: 40, max: 60 },
  { label: 'Sydney', values: [] },
]
const plot = (props: Partial<BoxPlotProps> = {}) => (
  <BoxPlot label="times" groups={groups} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'times' })
const reading = () => slider().getAttribute('aria-valuetext')

describe('readValues', () => {
  it('finds the quartiles of a few values', () => {
    expect(five([7])).toEqual([7, 7, 7, 7, 7])
    expect(five([2, 1])).toEqual([1, 1.25, 1.5, 1.75, 2])
    expect(five([3, 1, 2])).toEqual([1, 1.5, 2, 2.5, 3])
    expect(five([4, 3, 2, 1])).toEqual([1, 1.75, 2.5, 3.25, 4])
    expect(five([5, 5, 5, 5])).toEqual([5, 5, 5, 5, 5])
  })

  it('ends a whisker at the last value within 1.5 times the box', () => {
    // The box is 2 to 4, so 7 is the last place that is not far out.
    expect(readValues([1, 2, 3, 4, 7])).toMatchObject({ high: 7, outliers: new Float64Array() })
    const box = readValues([-20, 1, 2, 3, 4, 5, 6, 7, 40])
    expect(box).toMatchObject({ low: 1, q1: 2, median: 4, q3: 6, high: 7, count: 9 })
    expect([...(box?.outliers ?? [])]).toEqual([-20, 40])
  })

  it('never ends a whisker inside the box', () => {
    // The upper quartile is 25, which is beyond every value that is not far out.
    expect(five([0, 0, 0, 100])).toEqual([0, 0, 0, 25, 25])
  })

  it('leaves out what is not a number', () => {
    expect(five([Number.NaN, 1, null, 2, undefined, 3, Number.POSITIVE_INFINITY])).toEqual([
      1, 1.5, 2, 2.5, 3,
    ])
    expect(readValues([])).toBeNull()
    expect(readValues([Number.NaN, null])).toBeNull()
  })
})

describe('readBoxes', () => {
  const summary = { label: 'a', min: 1, q1: 2, median: 3, q3: 4, max: 5 }
  const read = (...all: BoxPlotGroup[]) => readBoxes(all, 200, true)

  it('takes a summary that is not in order for a missing one', () => {
    expect(read(summary).rows[0]?.box).toMatchObject({ low: 1, median: 3, high: 5, count: null })
    expect(read({ ...summary, q1: 9 }).empty).toBe(true)
    expect(read({ ...summary, median: Number.NaN }).empty).toBe(true)
  })

  it('leaves out an outlier of a summary that is none', () => {
    const box = read({ ...summary, outliers: [3, 5, 6, Number.NaN, 0] }).rows[0]?.box
    expect([...(box?.outliers ?? [])]).toEqual([0, 6])
  })

  it('makes room for outliers only when they are drawn', () => {
    const far = { ...summary, outliers: [1000] }
    expect(readBoxes([far], 200, true).ticks.at(-1)).toBe(1000)
    expect(readBoxes([far], 200, false).ticks.at(-1)).toBe(5)
  })

  it('draws thousands of outliers with a few dots, and quickly', () => {
    const values = Array.from({ length: 200_000 }, (_, i) => (i % 10 === 0 ? 500 + (i % 997) : 1))
    const start = performance.now()
    const model: BoxModel = read({ label: 'a', values })
    const { groups: all, each } = dotsFor(model, 240, 60)
    expect(performance.now() - start).toBeLessThan(1000)
    expect(model.outliers).toBe(20_000)
    expect(all[0]?.length).toBeLessThanOrEqual((240 / 6 + 1) * 10)
    // No dot is more than it says.
    expect((all[0]?.length ?? 0) * each).toBeGreaterThanOrEqual(20_000)
  })

  it('gives every outlier a dot of its own while there is room', () => {
    const { groups: all, each } = dotsFor(read({ ...summary, outliers: [9, 9, -3] }), 240, 60)
    expect(each).toBe(1)
    expect(all[0]?.map(([, aside]) => aside)).toEqual([0, -3, 3])
  })
})

describe('BoxPlot', () => {
  it('reads all numbers of a group with the arrow keys', async () => {
    render(plot())
    await userEvent.tab()
    expect(document.activeElement).toBe(slider())
    expect(reading()).toBe(
      'Mumbai: median 3, middle half 2 to 4, whiskers 1 to 4, outliers 1, 100, values 5',
    )
    fireEvent.change(slider(), { target: { value: '1' } })
    expect(reading()).toBe('Oregon: median 30, middle half 20 to 40, whiskers 10 to 60, outliers 0')
    fireEvent.change(slider(), { target: { value: '2' } })
    expect(reading()).toBe('Sydney: no value')
  })

  it('goes down with the arrow down when the boxes lie', async () => {
    render(plot({ horizontal: true }))
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}')
    expect(reading()).toMatch(/^Oregon/)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(reading()).toMatch(/^Mumbai/)
  })

  it('has the same numbers in a table', async () => {
    render(plot({ format: (value) => `${value} ms` }))
    const table = await waitFor(() => screen.getByRole('table', { name: 'times' }))
    const rows = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(rows).toEqual([
      ['Group', 'median', 'middle half', 'whiskers', 'outliers', 'values'],
      ['Mumbai', '3 ms', '2 ms to 4 ms', '1 ms to 4 ms', '1, 100 ms', '5'],
      ['Oregon', '30 ms', '20 ms to 40 ms', '10 ms to 60 ms', '0', ''],
      ['Sydney', 'no value'],
    ])
  })

  it('says how many outliers there are, drawn or not', () => {
    const { rerender } = render(plot())
    expect(screen.getByText('1 outlier')).toBeTruthy()
    rerender(plot({ outliers: false }))
    expect(screen.getByText('1 outlier is not drawn.')).toBeTruthy()
  })

  it('says how many groups are left out', () => {
    const many = Array.from({ length: 1000 }, () => ({ label: 'same', values: [1, 2, 3] }))
    render(plot({ groups: many }))
    expect(screen.getByText('800 more are not drawn.')).toBeTruthy()
    expect(slider().getAttribute('max')).toBe('199')
  })

  it('tells empty from loading', () => {
    const { rerender } = render(plot({ groups: [groups[2] as BoxPlotGroup], emptyText: 'none' }))
    expect(screen.getByText('none')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(plot({ groups: [], emptyText: 'none', loading: true }))
    expect(screen.queryByText('none')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})
