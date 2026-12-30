import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { BarChart, type BarChartProps } from '.'
import { readBars } from './bars'

interface Row {
  month: string
  web: unknown
  shop: unknown
}
const rows: Row[] = [
  { month: 'Jan', web: 30, shop: 10 },
  { month: 'Feb', web: 20, shop: null },
  { month: 'Mar', web: 25, shop: -75 },
]
const chart = (props: Partial<BarChartProps<Row>> = {}) => (
  <BarChart
    label="orders"
    data={rows}
    x="month"
    series={[
      { key: 'web', label: 'website' },
      { key: 'shop', label: 'shop' },
    ]}
    {...props}
  />
)
const said = () => screen.getByRole('slider').getAttribute('aria-valuetext')
const read = (data: readonly object[], kind: 'grouped' | 'stacked' | 'share') =>
  readBars(
    data,
    'month',
    [
      { key: 'web', label: 'website' },
      { key: 'shop', label: 'shop' },
    ],
    [],
    kind,
    'en',
  )

describe('BarChart', () => {
  it('reads a group out, and says when a value is missing', () => {
    render(chart())
    const slider = screen.getByRole('slider', { name: 'orders' })
    act(() => slider.focus())
    expect(said()).toBe('Jan: website 30, shop 10')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(said()).toBe('Feb: website 20, shop no value')
    // Seen as well as heard, while the keyboard is on it.
    expect(document.querySelector('.dz-plot-readout')?.textContent).toContain('no value')
    act(() => slider.blur())
    expect(document.querySelector('.dz-plot-readout')).toBeNull()
  })

  it('adds the sum for a stack, and the shares for one of 100%', () => {
    const { rerender } = render(chart({ kind: 'stacked', totalLabel: 'together' }))
    expect(said()).toBe('Jan: website 30, shop 10, together 40')
    rerender(chart({ kind: 'share' }))
    expect(said()).toBe('Jan: website 30 (75%), shop 10 (25%), in all 40')
  })

  it('leaves out a limit that is no number', () => {
    render(
      chart({
        thresholds: [
          { value: Number.NaN, label: 'broken' },
          { value: 20, label: 'goal' },
        ],
      }),
    )
    expect(screen.queryByText(/broken/)).toBeNull()
    expect(screen.getByText(/goal/)).toBeTruthy()
  })

  it('takes two series and two limits with one name', () => {
    const problems = vi.spyOn(console, 'error')
    const twice = { key: 'web', label: 'website' } as const
    const limit = { value: 5, label: 'goal' }
    render(chart({ series: [twice, twice], thresholds: [limit, limit] }))
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('draws 200 rows at most: the last days, or the first names', () => {
    const days = Array.from({ length: 20_000 }, (_, i) => ({ month: i, web: i, shop: 1 }))
    const { container, rerender } = render(chart({ data: days as never }))
    expect(container.querySelectorAll('.dz-bars-row')).toHaveLength(200)
    expect(screen.getByText('19,800 more are not drawn.')).toBeTruthy()
    act(() => screen.getByRole('slider').focus())
    expect(said()).toMatch(/^19800:/)
    const names = days.map((row) => ({ ...row, month: `n${row.month}` }))
    rerender(chart({ data: names as never }))
    fireEvent.change(screen.getByRole('slider'), { target: { value: '0' } })
    expect(said()).toMatch(/^n0:/)
  })

  it('draws as many rows as can be seen in the width', () => {
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(290)
    const days = Array.from({ length: 150 }, (_, i) => ({ month: i, web: i, shop: 1 }))
    const { container, rerender } = render(chart({ data: days as never, kind: 'stacked' }))
    expect(container.querySelectorAll('.dz-bars-row')).toHaveLength(110)
    // A year of five series has room on a phone.
    const series = ['a', 'b', 'c', 'd', 'e'].map((key) => ({ key: 'web', label: key }) as const)
    rerender(chart({ data: days.slice(0, 12) as never, series }))
    expect(container.querySelectorAll('.dz-bars-row')).toHaveLength(12)
    expect(container.querySelector('.dz-bars-body')?.hasAttribute('data-tight')).toBe(true)
    width.mockRestore()
  })

  it('can be stopped while bars are live', async () => {
    const live = [{ key: 'web', label: 'website', signal: 'live' }] as const
    const { container } = render(<Dotzy motion="lively">{chart({ series: live })}</Dotzy>)
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
    expect(container.querySelector('.dz-bars-body')?.hasAttribute('data-paused')).toBe(true)
  })

  it('has the same in a table', async () => {
    render(chart({ kind: 'stacked', xLabel: 'month of the year' }))
    const table = await screen.findByRole('table', { name: 'orders' })
    const cells = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells).toEqual([
      ['month of the year', 'website', 'shop', 'in all'],
      ['Jan', '30', '10', '40'],
      ['Feb', '20', 'no value', '20'],
      ['Mar', '25', '-75', '-50'],
    ])
  })

  it('writes totals only on stacks', () => {
    const { container, rerender } = render(chart({ kind: 'stacked', totals: true }))
    const totals = () =>
      [...container.querySelectorAll('.dz-bars-total')].map((one) => one.textContent)
    expect(totals()).toEqual(['40', '20', '-50'])
    rerender(chart({ totals: true }))
    expect(totals()).toEqual([])
  })

  it('takes whatever a page gives', () => {
    const problems = vi.spyOn(console, 'error')
    const strange = [
      { month: 'a', web: Number.NaN, shop: 5 },
      { month: 'a', web: Number.POSITIVE_INFINITY, shop: 10n },
      { month: new Map(), web: 1e308, shop: 1e308 },
      {
        month: 'c',
        web: 1,
        get shop(): number {
          throw new Error('not now')
        },
      },
      null,
    ] as unknown as Row[]
    for (const kind of ['grouped', 'stacked', 'share'] as const) {
      for (const horizontal of [false, true]) {
        const { container, unmount } = render(
          chart({ data: strange, kind, horizontal, totals: true }),
        )
        expect(container.innerHTML).not.toMatch(/NaN|Infinity/)
        unmount()
      }
    }
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('goes down with the arrow down when the bars lie, and up with the arrow up', async () => {
    render(chart({ horizontal: true }))
    await userEvent.tab()
    const said = () => screen.getByRole('slider').getAttribute('aria-valuetext')
    const first = said()
    await userEvent.keyboard('{ArrowDown}')
    const second = said()
    expect(second).not.toBe(first)
    await userEvent.keyboard('{ArrowUp}{ArrowUp}')
    expect(said()).toBe(first)
  })

  it('tells empty from loading', () => {
    const { rerender } = render(chart({ data: [], emptyText: 'no orders' }))
    expect(screen.getByText('no orders')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(chart({ data: [], emptyText: 'no orders', loading: true }))
    expect(screen.queryByText('no orders')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
    rerender(chart({ loading: true }))
    expect(said()).toContain('Jan')
  })

  it('puts the state of a series in words', () => {
    render(chart({ series: [{ key: 'web', label: 'website', signal: 'failed' }] }))
    expect(screen.getByRole('listitem').textContent).toBe('website: failed')
  })
})

describe('readBars', () => {
  it('stacks what is below zero down from zero', () => {
    const { rows: all, min, max } = read(rows, 'stacked')
    expect([min, max]).toEqual([-100, 50])
    const [web, shop] = all[2]?.bars ?? []
    expect(web).toMatchObject({ below: false, from: 100 / 150, to: 125 / 150 })
    expect(shop).toMatchObject({ below: true, from: 25 / 150, to: 100 / 150 })
  })

  it('makes every stack 100%, also with values below zero', () => {
    const { rows: all, min, max } = read(rows, 'share')
    expect([min, max]).toEqual([-1, 1])
    for (const { bars } of all)
      expect(bars.reduce((sum, { from, to }) => sum + to - from, 0)).toBeCloseTo(0.5)
  })

  it('draws zeros as nothing but a place', () => {
    const { rows: all, empty } = read([{ month: 'Jan', web: 0, shop: 0 }], 'share')
    expect(empty).toBe(false)
    expect(all[0]?.bars.map(({ from, to }) => to - from)).toEqual([0, 0])
  })
})
