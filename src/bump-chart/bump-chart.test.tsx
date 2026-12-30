import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { BumpChart, type BumpChartProps, type BumpChartRow } from '.'
import { heightAt } from './climbs'
import { looksOf, readPlaces } from './places'

const moments = ['a', 'b', 'c']
const rows: BumpChartRow[] = [
  { label: 'Ash', values: [1, 5, 9] },
  { label: 'Elm', values: [3, 5, null] },
  { label: 'Oak', values: [2, 1, 4] },
  { label: 'Yew', values: [Number.NaN, 5, 7] },
]
const read = (
  all: readonly BumpChartRow[],
  options: { top?: number; leastFirst?: boolean; at?: string[] } = {},
) => {
  const { top, leastFirst = false, at = moments } = options
  return readPlaces(at, all, { leastFirst, top, most: 200, locale: 'en-GB' })
}
const of = (model: ReturnType<typeof read>, kind: 'place' | 'slot') =>
  Object.fromEntries(model.lines.map(({ label, spots }) => [label, spots.map((one) => one[kind])]))

const chart = (props: Partial<BumpChartProps> = {}) => (
  <BumpChart label="trees" moments={moments} rows={rows} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'trees' })
const reading = () => slider().getAttribute('aria-valuetext')

afterEach(() => vi.restoreAllMocks())

describe('readPlaces', () => {
  it('gives equal values one place and leaves out the next, and no two stand in one slot', () => {
    const model = read(rows)
    expect(of(model, 'place')).toEqual({
      Ash: [3, 1, 1],
      Yew: [null, 1, 2],
      Oak: [2, 4, 3],
      Elm: [1, 1, null],
    })
    // Elm was above Ash before, so it stays there. Yew was not there.
    expect(of(model, 'slot')).toEqual({
      Ash: [3, 2, 1],
      Yew: [null, 3, 2],
      Oak: [2, 4, 3],
      Elm: [1, 1, null],
    })
  })

  it('has the smallest value first when asked', () => {
    expect(of(read(rows, { leastFirst: true }), 'place').Ash).toEqual([1, 2, 3])
  })

  it('takes places as they are, also when they are only a part of a long list', () => {
    const model = read([
      { label: 'x', places: [400, 402, 900_000] },
      { label: 'y', places: [401, 0, 401.5] },
      { label: 'z', places: [400, 400, 399] },
    ])
    expect(of(model, 'place')).toEqual({
      x: [400, 402, 900_000],
      y: [401, null, null],
      z: [400, 400, 399],
    })
    // Two are at 400, and what comes after makes room.
    expect(of(model, 'slot')).toMatchObject({ x: [400, 402, 900_000], y: [402, null, null] })
    expect([model.first, model.last]).toEqual([399, 900_000])
  })

  it('leaves a gap where a line is below the last place that is drawn', () => {
    const model = read(rows, { top: 2 })
    expect(of(model, 'slot')).toEqual({
      Ash: [null, 2, 1],
      Yew: [null, null, 2],
      Oak: [2, null, null],
      Elm: [1, 1, null],
    })
    expect(of(model, 'place').Ash).toEqual([3, 1, 1])
    expect(read(rows, { top: 1 }).below).toBe(2)
  })

  it('puts times in order, with their values, and keeps the last ones', () => {
    const at = [new Date(2026, 0, 2), new Date(2026, 0, 1)]
    const options = { leastFirst: false, top: undefined, most: 200, locale: undefined }
    const all = [{ label: 'x', values: [7, 3] }]
    const values = (model: ReturnType<typeof readPlaces>) =>
      model.lines[0]?.spots.map(({ value }) => value)
    expect(values(readPlaces(at, all, options))).toEqual([3, 7])
    const short = readPlaces(at, all, { ...options, most: 1 })
    expect([short.earlier, values(short)]).toEqual([1, [7]])
  })

  it('draws 40 places of a thousand things, and quickly', () => {
    const at = Array.from({ length: 200 }, (_, i) => String(i))
    const many = Array.from({ length: 1000 }, (_, i) => ({
      label: 'same',
      values: at.map((_, m) => (i * 7919 + m * m * 31) % 1009),
    }))
    const start = performance.now()
    const model = read(many, { at })
    expect(performance.now() - start).toBeLessThan(3000)
    expect([model.first, model.last]).toEqual([1, 40])
    expect(new Set(model.lines.map(({ key }) => key)).size).toBe(model.lines.length)
  })
})

it('lets 12 lines stand out, and of more only the first five or those with a colour', () => {
  const loud = (count: number, colored?: number) => {
    const all = Array.from({ length: count }, (_, i) => ({
      label: String(i),
      places: [i + 1],
      color: i === colored ? 'good' : undefined,
    }))
    const looks = looksOf(read(all, { at: ['now'] }).lines)
    return looks.flatMap((look, i) => (look === null ? [] : [i]))
  }
  expect(loud(12)).toHaveLength(12)
  expect(loud(13)).toEqual([0, 1, 2, 3, 4])
  expect(loud(13, 9)).toEqual([9])
})

it('finds the height of a line between two moments, and not in a gap', () => {
  expect(heightAt([0.2, 0.6, null, 1], 0)).toBe(0.2)
  expect(heightAt([0.2, 0.6, null, 1], 1 / 6)).toBeCloseTo(0.4)
  expect(heightAt([0.2, 0.6, null, 1], 1.8 / 3)).toBeNull()
  expect(heightAt([0.5], 0.5)).toBe(0.5)
})

describe('BumpChart', () => {
  it('starts at who leads now, and goes from line to line and along one', async () => {
    render(chart({ labels: { value: 'metres' } }))
    await userEvent.tab()
    expect(document.activeElement).toBe(slider())
    expect(reading()).toBe('Ash, c: place 1, metres 9')
    await userEvent.keyboard('{ArrowLeft}')
    expect(reading()).toBe('Ash, b: place 1, shared, up 2, metres 5')
    await userEvent.keyboard('{ArrowDown}{ArrowDown}')
    expect(reading()).toBe('Oak, b: place 4, down 2, metres 1')
    await userEvent.keyboard('{End}{ArrowDown}{ArrowDown}{ArrowDown}')
    expect(reading()).toBe('Elm, c: no place')
    await userEvent.keyboard('{Home}{ArrowLeft}')
    expect(reading()).toBe('Elm, a: place 1, metres 3')
  })

  it('finds the line under the pointer', () => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 200, 400),
    )
    render(chart())
    const plot = slider().closest('label') as Element
    fireEvent.pointerMove(plot, { clientX: 8, clientY: 160 })
    expect(reading()).toMatch(/^Oak, a/)
    fireEvent.pointerMove(plot, { clientX: 190, clientY: 390 })
    expect(reading()).toMatch(/^Oak, c/)
  })

  it('has every place in a table', async () => {
    render(chart({ rows: rows.slice(0, 2), format: (value) => `${value} m` }))
    const table = await waitFor(() => screen.getByRole('table', { name: 'trees' }))
    const cells = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells).toEqual([
      ['Name', 'a', 'b', 'c'],
      ['Ash', 'place 2, value 1 m', 'place 1, shared, up 1, value 5 m', 'place 1, value 9 m'],
      ['Elm', 'place 1, value 3 m', 'place 1, shared, value 5 m', 'no place'],
    ])
  })

  it('names a line under the picture that is gone at the end, when there is no name for it', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(320)
    const { unmount } = render(chart())
    expect(screen.getByText('Not there at the end: Elm')).toBeTruthy()
    unmount()
    // With more room it has its name at the start.
    width.mockReturnValue(900)
    render(chart())
    expect(screen.queryByText(/Not there at the end/)).toBeNull()
  })

  it('says how many are always further down', () => {
    render(chart({ top: 1 }))
    expect(screen.getByText('2 more are always further down.')).toBeTruthy()
  })

  it('tells empty from loading', () => {
    const { rerender } = render(chart({ rows: [], emptyText: 'none' }))
    expect(screen.getByText('none')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(chart({ moments: [], emptyText: 'none', loading: true }))
    expect(screen.queryByText('none')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})
