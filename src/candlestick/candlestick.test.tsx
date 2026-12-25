import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { Candlestick, type CandlestickDay, type CandlestickProps } from '.'
import { columnsFor } from './candles'
import { cut, daysIn, dayTicks, PITCH, readDays } from './days'

const week: CandlestickDay[] = [
  { day: '2026-03-05', open: 10, high: 13, low: 9, close: 12, volume: 500 },
  { day: '2026-03-06', open: 12, high: 12.5, low: 8, close: 9, volume: 700 },
  { day: '2026-03-09', open: 9, high: 11, low: 9, close: 9 },
]
/** Every day has trade. */
const many = (count: number): CandlestickDay[] =>
  Array.from({ length: count }, (_, i) => ({
    day: new Date(2010, 0, 1 + i),
    open: 100 + (i % 7),
    close: 100 + (i % 5),
    high: 110,
    low: 95,
    volume: 10,
  }))
const chart = (props: Partial<CandlestickProps> = {}) => (
  <Dotzy locale="en-GB">
    <Candlestick label="price" data={week} {...props} />
  </Dotzy>
)
const slider = () => screen.getByRole('slider', { name: 'price' })
const said = () => slider().getAttribute('aria-valuetext')
const thumb = (end: 'from' | 'to') => screen.getByRole('slider', { name: `range shown ${end}` })

describe('Candlestick', () => {
  it('begins at the last day and reads each one', () => {
    render(chart())
    act(() => slider().focus())
    expect(said()).toBe('9 Mar 2026: open 9, high 11, low 9, close 9, unchanged')
    fireEvent.change(slider(), { target: { value: '1' } })
    expect(said()).toBe('6 Mar 2026: open 12, high 12.5, low 8, close 9, down 25%, volume 700')
    fireEvent.change(slider(), { target: { value: '0' } })
    expect(said()).toContain('up 20%')
  })

  it('has the same in a table', async () => {
    render(chart())
    const table = await screen.findByRole('table', { name: 'price' })
    const rows = within(table).getAllByRole('row')
    expect(rows.map((row) => [...row.children].map((cell) => cell.textContent))).toEqual([
      ['day', 'open', 'high', 'low', 'close', 'volume'],
      ['5 Mar 2026', '10', '13', '9', '12', '500'],
      ['6 Mar 2026', '12', '12.5', '8', '9', '700'],
      ['9 Mar 2026', '9', '11', '9', '9', ''],
    ])
  })

  it('shows other days with the slider', async () => {
    const onRangeChange = vi.fn()
    render(chart({ data: many(40), onRangeChange }))
    act(() => thumb('from').focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(onRangeChange).toHaveBeenLastCalledWith([new Date(2010, 0, 2), new Date(2010, 1, 9)])
    expect(thumb('from').getAttribute('aria-valuetext')).toBe('2 Jan 2010')
    expect(Number(slider().getAttribute('max'))).toBe(38)
  })

  it('stays at the newest day when more come', () => {
    const { rerender } = render(chart({ data: many(40) }))
    act(() => thumb('from').focus())
    fireEvent.change(thumb('from'), { target: { value: '30' } })
    rerender(chart({ data: many(45) }))
    expect(thumb('to').getAttribute('aria-valuetext')).toBe('14 Feb 2010')
    expect(thumb('from').getAttribute('aria-valuetext')).toBe('31 Jan 2010')
  })

  it('shows the days that the page gives, also in the wrong order', () => {
    const { rerender } = render(
      chart({ data: many(40), range: [new Date(2010, 0, 20), new Date(2010, 0, 10)] }),
    )
    expect(Number(slider().getAttribute('max'))).toBe(10)
    rerender(chart({ data: many(40), range: [new Date(1999, 0, 1), new Date(Number.NaN)] }))
    expect(Number(slider().getAttribute('max'))).toBe(39)
  })

  it('takes whatever a page gives', () => {
    const problems = vi.spyOn(console, 'error')
    const strange = [
      { day: 'soon', open: 1, close: 2 },
      { day: Number.NaN, open: 1, close: 2 },
      { day: 1e300, open: 1, close: 2 },
      { day: '2026-01-02', open: null, close: 2 },
      { day: '2026-01-03', open: 0, close: 1e308, high: Number.NaN, low: 5, volume: -3 },
      { day: '2026-01-01', open: -1e308, close: 0, volume: Number.POSITIVE_INFINITY },
      { day: '2026-01-01', open: -1e308, close: 0, volume: 0 },
    ]
    const { container, rerender } = render(chart({ data: strange }))
    expect(container.innerHTML).not.toMatch(/NaN|Infinity|∞/)
    expect(Number(slider().getAttribute('max'))).toBe(1)
    rerender(chart({ data: [{ day: 0, open: 0, close: 0 }] }))
    expect(container.innerHTML).not.toMatch(/NaN|Infinity|∞/)
    expect(problems).not.toHaveBeenCalled()
    problems.mockRestore()
  })

  it('has no dates from a server, which may be in another time zone', () => {
    const page = renderToString(chart({ data: many(40) }))
    expect(page).toContain('range shown')
    expect(page).not.toMatch(/2010|Jan/)
  })

  it('has a look for days that end where they began', () => {
    const { rerender } = render(chart())
    expect(screen.getByRole('list').textContent).toBe('updownunchanged')
    rerender(chart({ data: week.slice(0, 2) }))
    expect(screen.getByRole('list').textContent).toBe('updown')
  })

  it('tells empty from loading', () => {
    const { rerender } = render(chart({ data: [] }))
    expect(screen.getByText('Nothing to show')).toBeTruthy()
    rerender(chart({ data: [], loading: true }))
    expect(screen.queryByText('Nothing to show')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
  })
})

describe('the days', () => {
  it('keeps places for days without trade, and gives them up for room', () => {
    const days = readDays(week)
    expect(days.map(({ slot }) => slot)).toEqual([0, 1, 4])
    expect(cut(days, 0, 2, 5 * PITCH, true).candles.map(({ at }) => at)).toEqual([0.5, 1.5, 4.5])
    expect(cut(days, 0, 2, 3 * PITCH, true).candles.map(({ at }) => at)).toEqual([0.5, 1.5, 2.5])
    expect(cut(days, 0, 2, 900, false).gaps).toBe(false)
  })

  it('counts a month as one step, whatever its length', () => {
    const months = Array.from({ length: 30 }, (_, i) => ({
      day: new Date(2024, i, 1),
      open: 1,
      close: 2,
    }))
    expect(readDays(months).at(-1)?.slot).toBe(29)
  })

  it('puts days together: first open, last close, highest, lowest, and all that was traded', () => {
    const { candles, merged } = cut(readDays(week), 0, 2, PITCH, true)
    expect(merged).toBe(3)
    expect(candles).toHaveLength(1)
    expect(candles[0]).toMatchObject({ open: 10, close: 9, high: 13, low: 8, volume: 1200 })
  })

  it('keeps candles as they are while the range moves', () => {
    const days = readDays(many(1000))
    const starts = (from: number) =>
      cut(days, from, from + 499, 600, true).candles.map(({ from: time }) => time)
    const [here, next] = [starts(100), starts(103)]
    expect(next.slice(1, 40).every((time) => here.includes(time))).toBe(true)
  })

  it('has room for every candle at any width', () => {
    const days = readDays(many(3000))
    for (const width of [1, 200, 333, 900, 2000]) {
      const { view, merged } = cut(days, 7, 2900, width, true)
      const pitch = (width / (view.right - view.left)) * merged
      // At both ends a candle may be cut in two by the range, which takes one more place.
      if (width > 100) expect(pitch).toBeGreaterThan(PITCH * 0.9)
      expect(columnsFor(pitch) % 2).toBe(1)
    }
  })

  it('finds the days of a range, and always at least one', () => {
    const days = readDays(week)
    const [a = 0, , c = 0] = days.map(({ from }) => from)
    expect(daysIn(days, [a, c])).toEqual([0, 2])
    expect(daysIn(days, [a + 1, c - 1])).toEqual([1, 1])
    expect(daysIn(days, [c + 5, c + 9])).toEqual([2, 2])
    expect(daysIn(days, [0, 5])).toEqual([0, 0])
  })

  it('names no hours when there are only days', () => {
    const days = readDays(week)
    const names = dayTicks(days, 0, 2, cut(days, 0, 2, 900, true), 900, 'en')
    expect(names.map(({ label }) => label)).toEqual(['Mar 5', 'Mar 6', 'Mar 9'])
    const hours = readDays([9, 12, 15].map((h) => ({ ...week[0], day: new Date(2026, 2, 5, h) })))
    const shown = cut(hours, 0, 2, 900, true)
    expect(dayTicks(hours, 0, 2, shown, 900, 'en')[0]?.label).toMatch(/9:00/)
  })

  it('names days under the axis without names that touch', () => {
    const days = readDays(many(700))
    const shown = cut(days, 0, 699, 300, true)
    const names = dayTicks(days, 0, 699, shown, 300, 'en')
    expect(names.length).toBeGreaterThan(1)
    names.slice(1).forEach(({ at }, i) => {
      expect((at - (names[i]?.at ?? 0)) * 300).toBeGreaterThan(40)
    })
  })
})
