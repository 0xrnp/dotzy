import { act, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { BarChart } from '../bar-chart'
import { Candlestick } from '../candlestick'
import { Chart } from '../chart'
import { Donut } from '../donut'
import { Heatmap } from '../heatmap'
import { Histogram } from '../histogram'
import { Radar } from '../radar'
import { Scatter } from '../scatter'

const reading = () => screen.getByRole('slider').getAttribute('aria-valuetext')
const rows = ['mon', 'tue', 'wed', 'thu'].map((day, i) => ({ day, n: 10 * (i + 1) }))

/** What a phone sends for a tap: the finger, which leaves, and then a mouse that was never there. */
function tap(target: Element, x: number, y: number) {
  const at = { clientX: x, clientY: y }
  fireEvent.pointerOver(target, { ...at, pointerType: 'touch' })
  fireEvent.pointerDown(target, { ...at, pointerType: 'touch' })
  fireEvent.pointerUp(target, { ...at, pointerType: 'touch' })
  fireEvent.pointerOut(target, { ...at, pointerType: 'touch' })
  fireEvent.mouseDown(target, at)
  fireEvent.mouseUp(target, at)
  fireEvent.click(target, at)
}

describe('a tap', () => {
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 400),
    )
  })
  afterEach(() => vi.restoreAllMocks())

  const label = () => screen.getByRole('slider').closest('label') as Element
  const charts: [string, ReactNode, () => Element, number, number, RegExp][] = [
    [
      'BarChart',
      <BarChart key="a" label="a" data={rows} x="day" series={[{ key: 'n', label: 'n' }]} />,
      label,
      150,
      200,
      /^tue/,
    ],
    [
      'Chart',
      <Chart key="a" label="a" data={rows} x="day" series={[{ key: 'n', label: 'n' }]} />,
      label,
      135,
      200,
      /^tue/,
    ],
    [
      'Donut',
      <Donut
        key="a"
        label="a"
        parts={rows.map(({ day }) => ({ key: day, label: day, value: 1 }))}
      />,
      label,
      395,
      260,
      /^tue/,
    ],
    [
      'Histogram',
      <Histogram key="a" label="a" values={[1, 2, 3, 4, 5, 6, 7, 8]} />,
      label,
      390,
      9,
      /8/,
    ],
    [
      'Scatter',
      <Scatter
        key="a"
        label="a"
        data={[
          { x: 0, y: 0 },
          { x: 10, y: 10 },
        ]}
        x="x"
        y="y"
      />,
      label,
      400,
      0,
      /x 10/,
    ],
    [
      'Heatmap',
      <Heatmap
        key="a"
        label="a"
        rows={['a', 'b']}
        columns={['c', 'd']}
        values={[
          [1, 2],
          [3, 4],
        ]}
      />,
      () => document.querySelector('[data-row="1"][data-column="1"]') as Element,
      0,
      0,
      /^b, d/,
    ],
  ]
  it.each(charts)(
    'shows what is under the finger, and keeps it: %s',
    (_, chart, target, x, y, text) => {
      render(chart)
      tap(target(), x, y)
      expect(document.activeElement).toBe(screen.getByRole('slider'))
      expect(reading()).toMatch(text)
      // Seen as well, and not only said.
      if (!_.match(/Histogram|Heatmap|Donut/))
        expect(document.querySelector('[class$=readout]')).toBeTruthy()
    },
  )
})

describe('what is read', () => {
  const more = [{ day: 'sat', n: 1 }, { day: 'sun', n: 2 }, ...rows]
  const series = [{ key: 'n', label: 'n' }] as const
  const candles = (list: readonly number[]) =>
    list.map((day) => ({ day: new Date(2026, 2, day), open: day, close: day + 1 }))
  const radar = (list: typeof rows) => (
    <Radar
      label="a"
      axes={list.map(({ day }) => ({ key: day, label: day }))}
      series={[{ key: 'n', label: 'n', values: list.map(({ n }) => n) }]}
    />
  )
  const charts: [string, ReactNode, ReactNode][] = [
    [
      'BarChart',
      <BarChart key="a" label="a" data={rows} x="day" series={series} />,
      <BarChart key="a" label="a" data={more} x="day" series={series} />,
    ],
    [
      'Chart',
      <Chart key="a" label="a" data={rows} x="day" series={series} />,
      <Chart key="a" label="a" data={more} x="day" series={series} />,
    ],
    ['Radar', <div key="a">{radar(rows)}</div>, <div key="a">{radar(more)}</div>],
    [
      'Candlestick',
      <Candlestick key="a" label="a" data={candles([10, 11, 12])} />,
      <Candlestick key="a" label="a" data={candles([3, 4, 5, 10, 11, 12])} />,
    ],
  ]
  it.each(charts)('stays the same when more comes in front of it: %s', (_, before, after) => {
    const { rerender } = render(before)
    act(() => screen.getByRole('slider').focus())
    fireEvent.change(screen.getByRole('slider'), { target: { value: '1' } })
    const was = reading()
    rerender(after)
    expect(reading()).toBe(was)
  })
})
