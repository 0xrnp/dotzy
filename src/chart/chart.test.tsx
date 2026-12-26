import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Chart, type ChartProps, Sparkline } from '.'

interface Row {
  day: Date
  hits: number
  misses: number | null
}

const rows: Row[] = [
  { day: new Date(2026, 4, 1), hits: 10, misses: 1 },
  { day: new Date(2026, 4, 2), hits: 30, misses: null },
  { day: new Date(2026, 4, 3), hits: -20, misses: 4 },
]
const chart = (props: Partial<ChartProps<Row>> = {}) => (
  <Chart
    label="traffic"
    data={rows}
    x="day"
    formatX={(x) => (x instanceof Date ? `day ${x.getDate()}` : String(x))}
    series={[
      { key: 'hits', label: 'hits' },
      { key: 'misses', label: 'misses' },
    ]}
    {...props}
  />
)
const reading = () => screen.getByRole('slider').getAttribute('aria-valuetext')

describe('Chart', () => {
  it('is a figure with a name', () => {
    render(chart())
    expect(screen.getByRole('figure', { name: 'traffic' })).toBeTruthy()
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'hits',
      'misses',
    ])
  })

  it('reads every value out along x, and says when one is missing', async () => {
    render(chart({ format: (value) => `${value} ms` }))
    await userEvent.tab()
    const slider = screen.getByRole('slider', { name: 'traffic' })
    expect(document.activeElement).toBe(slider)
    expect(reading()).toBe('day 3: hits -20 ms, misses 4 ms')
    fireEvent.change(slider, { target: { value: '1' } })
    expect(reading()).toBe('day 2: hits 30 ms, misses no value')
    expect(slider.getAttribute('max')).toBe('2')
    // Seen as well as heard, while the keyboard is on it.
    expect(screen.getByText('no value')).toBeTruthy()
    await userEvent.tab()
    expect(screen.queryByText('no value')).toBeNull()
  })

  it('has its values in a table', async () => {
    render(chart({ xLabel: 'date' }))
    const table = await screen.findByRole('table', { name: 'traffic' })
    const cells = within(table)
      .getAllByRole('row')
      .map((row) => [...row.children].map((cell) => cell.textContent))
    expect(cells).toEqual([
      ['date', 'hits', 'misses'],
      ['day 1', '10', '1'],
      ['day 2', '30', 'no value'],
      ['day 3', '-20', '4'],
    ])
  })

  it('sorts dates, and keeps the order of categories', () => {
    const { unmount } = render(chart({ data: [...rows].reverse() }))
    expect(reading()).toContain('day 3')
    unmount()
    render(
      <Chart
        label="by name"
        data={[
          { name: 'z', n: 1 },
          { name: 'a', n: 2 },
        ]}
        x="name"
        series={[{ key: 'n', label: 'n' }]}
      />,
    )
    expect(reading()).toBe('a: n 2')
  })

  it('puts the state of a series in words', () => {
    render(
      chart({
        series: [
          { key: 'hits', label: 'hits', signal: 'failed' },
          { key: 'misses', label: 'misses', signal: 'strained' },
        ],
        signalLabels: { strained: 'slow' },
      }),
    )
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'hits: failed',
      'misses: slow',
    ])
  })

  it('takes two rows with the same place along x', async () => {
    const warn = vi.spyOn(console, 'error')
    render(chart({ data: [rows[0], rows[0]].filter((row) => row !== undefined), kind: 'bar' }))
    expect(await screen.findAllByRole('rowheader')).toHaveLength(2)
    expect(warn).not.toHaveBeenCalled()
    warn.mockRestore()
  })

  it('takes one point', () => {
    render(chart({ data: rows.slice(0, 1) }))
    expect(reading()).toBe('day 1: hits 10, misses 1')
  })

  it('tells empty from loading', () => {
    const { rerender } = render(chart({ data: [], emptyText: 'no traffic' }))
    expect(screen.getByText('no traffic')).toBeTruthy()
    expect(screen.queryByRole('slider')).toBeNull()
    rerender(chart({ data: [], emptyText: 'no traffic', loading: true }))
    expect(screen.queryByText('no traffic')).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('Loading')
    expect(screen.getByRole('figure').getAttribute('aria-busy')).toBe('true')
    // Rows without a single number are empty too.
    rerender(chart({ data: [{ day: new Date(), hits: Number.NaN, misses: null }] }))
    expect(screen.getByText('Nothing to show')).toBeTruthy()
  })

  it('keeps showing values while it loads again', () => {
    render(chart({ loading: true }))
    expect(reading()).toContain('day 3')
  })

  it('draws a bar for zero and none for a missing value', () => {
    const { container } = render(
      chart({ kind: 'bar', data: [{ day: new Date(2026, 4, 1), hits: 0, misses: null }] }),
    )
    expect(container.querySelectorAll('.dz-chart-bar')).toHaveLength(1)
  })

  it('gives a series a colour of its own', () => {
    const { container } = render(
      chart({
        kind: 'bar',
        series: [
          { key: 'hits', label: 'hits', color: 'good' },
          { key: 'misses', label: 'misses' },
        ],
      }),
    )
    const colors = [
      ...container.querySelectorAll<HTMLElement>('.dz-chart-legend .dz-chart-mark'),
    ].map(({ style }) => style.getPropertyValue('--dz-chart-tone'))
    expect(colors).toEqual(['var(--dz-good)', ''])
  })

  it('has bars in the colour of work, like a line that says the same', () => {
    const { container } = render(
      chart({ kind: 'bar', series: [{ key: 'hits', label: 'hits', signal: 'live' }] }),
    )
    const mark = container.querySelector<HTMLElement>('.dz-chart-bar .dz-chart-mark')
    expect(mark?.style.getPropertyValue('--dz-chart-tone')).toBe('var(--dz-live, var(--dz-accent))')
  })

  it('names a threshold and its value', () => {
    render(chart({ thresholds: [{ value: 25, label: 'limit', signal: 'failed' }] }))
    expect(screen.getByText('limit 25')).toBeTruthy()
  })

  it('leaves out a threshold that is not a number, and keeps the axis where the data is', () => {
    const data = [
      { day: 1, hits: 1000 },
      { day: 2, hits: 1010 },
    ]
    const series = [{ key: 'hits', label: 'hits' }] as const
    const axis = (limits: { value: number; label: string }[]) => {
      const { container, unmount } = render(
        <Chart label="hits" data={data} x="day" series={series} thresholds={limits} />,
      )
      const text = container.textContent
      unmount()
      return text
    }
    expect(axis([{ value: Number.NaN, label: 'limit' }])).toBe(axis([]))
  })

  it('stays on its place when the data gets shorter', () => {
    const { rerender } = render(chart())
    act(() => screen.getByRole('slider').focus())
    rerender(chart({ data: rows.slice(0, 2) }))
    expect(reading()).toContain('day 2')
  })
})

describe('Sparkline', () => {
  it('takes more values than fit on the call stack', () => {
    const values = Array.from({ length: 1_000_000 }, (_, i) => i % 100)
    render(<Sparkline values={values} label="a long year" />)
    expect(screen.getByRole('img', { name: 'a long year' })).toBeTruthy()
  })

  it('is an image that says what it shows', () => {
    render(<Sparkline values={[1, null, 3]} label="errors, rising" />)
    expect(screen.getByRole('img', { name: 'errors, rising' })).toBeTruthy()
  })
})
