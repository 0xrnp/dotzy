import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Waterfall, type WaterfallProps, type WaterfallRow } from '.'
import { readSteps } from './steps'

const rows: WaterfallRow[] = [
  { label: 'May', value: 100, total: true },
  { label: 'Sales', value: 30 },
  { label: 'Pay', value: -150 },
  { label: 'Middle', total: true },
  { label: 'Loan', value: 60 },
  { label: 'June', total: true },
]
const chart = (props: Partial<WaterfallProps> = {}) => (
  <Waterfall label="money" rows={rows} {...props} />
)
const slider = () => screen.getByRole('slider', { name: 'money' })
const reading = () => slider().getAttribute('aria-valuetext')
const spans = (all: readonly WaterfallRow[]) =>
  readSteps(all, 200).steps.map(({ kind, from, to }) => [kind, from, to])

afterEach(() => vi.restoreAllMocks())

describe('readSteps', () => {
  it('begins every step where the last one ended, also across zero', () => {
    expect(spans(rows)).toEqual([
      ['total', 0, 100],
      ['up', 100, 130],
      ['down', 130, -20],
      ['total', 0, -20],
      ['up', -20, 40],
      ['total', 0, 40],
    ])
  })

  it('has zero and every bar inside the axis', () => {
    const { place, ticks } = readSteps(rows, 200)
    expect(ticks).toEqual([-50, 0, 50, 100, 150])
    expect([-50, 0, 150].map(place)).toEqual([0, 0.25, 1])
    expect(readSteps([{ label: 'a', value: -8 }], 200).place(0)).toBe(1)
  })

  it('starts from nothing without a total in front', () => {
    expect(
      spans([
        { label: 'a', value: 5 },
        { label: 'b', value: -5 },
      ]),
    ).toEqual([
      ['up', 0, 5],
      ['down', 5, 0],
    ])
  })

  it('goes on after a step without a number, and may start after one', () => {
    expect(
      spans([
        { label: 'a', value: null, total: true },
        { label: 'b', value: 5, total: true },
        { label: 'c', value: Number.NaN },
        { label: 'd', value: 0 },
        { label: 'e', value: 2 },
      ]),
    ).toEqual([
      ['missing', 0, 0],
      ['total', 0, 5],
      ['missing', 5, 5],
      ['same', 5, 5],
      ['up', 5, 7],
    ])
    expect(readSteps([{ label: 'a' }, { label: 'b', total: true }], 200).empty).toBe(true)
  })

  it('finds a total that says something else, and not one that is off by a rounding error', () => {
    const tenths = [0.1, 0.2, 0.3, -0.7].map((value, i) => ({ label: String(i), value }))
    expect(readSteps([...tenths, { label: 'end', value: -0.1, total: true }], 200).wrong).toEqual(
      [],
    )
    const { wrong, steps } = readSteps(
      [...rows.slice(0, 2), { label: 'end', value: 131, total: true }],
      200,
    )
    expect(wrong).toEqual([{ label: 'end', given: 131, sum: 130 }])
    expect(steps.at(-1)?.sum).toBe(130)
  })
})

describe('Waterfall', () => {
  it('reads every step with its sign and what is there after it', async () => {
    render(chart())
    await userEvent.tab()
    expect(document.activeElement).toBe(slider())
    expect(reading()).toBe('May: total 100')
    fireEvent.change(slider(), { target: { value: '1' } })
    expect(reading()).toBe('Sales: change +30, so far 130')
    fireEvent.change(slider(), { target: { value: '2' } })
    expect(reading()).toBe('Pay: change -150, so far -20')
  })

  it('goes down with the arrow down when the bars lie', async () => {
    render(chart({ horizontal: true }))
    await userEvent.tab()
    await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
    expect(reading()).toMatch(/^Sales/)
  })

  it('has the same numbers in a table, in the words of the page', async () => {
    const some = [...rows.slice(0, 3), { label: 'Rent' }, { label: 'June', total: true }]
    render(chart({ rows: some, format: (value) => `${value} k`, labels: { total: 'sum' } }))
    const table = await waitFor(() => screen.getByRole('table', { name: 'money' }))
    const cells = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells).toEqual([
      ['Step', 'change', 'so far'],
      ['May', 'sum', '100 k'],
      ['Sales', '+30 k', '130 k'],
      ['Pay', '-150 k', '-20 k'],
      ['Rent', 'no value', '-20 k'],
      ['June', 'sum', '-20 k'],
    ])
  })

  it('warns once about a total that is wrong, and draws the sum', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const wrong = [...rows.slice(0, 2), { label: 'June', value: 90, total: true }]
    const { rerender } = render(chart({ rows: wrong }))
    rerender(chart({ rows: [...wrong] }))
    expect(warn.mock.calls).toEqual([
      ['Waterfall: "June" is given as 90, and comes to 130. The sum is drawn.'],
    ])
    fireEvent.change(slider(), { target: { value: '2' } })
    expect(reading()).toBe('June: total 130')
  })

  it('draws the first ones of very many, and says how many are left out', () => {
    const many = Array.from({ length: 5000 }, () => ({ label: 'same', value: 1 }))
    render(chart({ rows: many }))
    expect(screen.getByText('4,800 more are not drawn.')).toBeTruthy()
    expect(slider().getAttribute('max')).toBe('199')
  })

  it('tells empty from loading', () => {
    const { rerender } = render(chart({ rows: [{ label: 'a', value: null }], emptyText: 'none' }))
    expect(screen.getByText('none')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(chart({ rows: [], emptyText: 'none', loading: true }))
    expect(screen.queryByText('none')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

it('comes out at zero when nothing is left, and keeps what is small beside billions', () => {
  const total = (...values: number[]) =>
    readSteps(
      [...values.map((value, i) => ({ label: `${i}`, value })), { label: 'end', total: true }],
      200,
    ).steps.at(-1)?.sum
  expect(total(0.3, -0.1, -0.2)).toBe(0)
  expect(total(1e9, -1e9, 0.5)).toBe(0.5)
})
