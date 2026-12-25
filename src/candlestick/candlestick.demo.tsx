import { useMemo, useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Candlestick, type CandlestickDay } from '.'

/** Made up, and the same at every visit. No trade on Saturday, Sunday and the first of January. */
function made(count: number, seed: number): CandlestickDay[] {
  let state = seed
  const chance = () => {
    state = (state * 16807) % 2147483647
    return state / 2147483647
  }
  const days: CandlestickDay[] = []
  let price = 140
  const day = new Date(2026, 5, 30)
  day.setDate(day.getDate() - Math.round((count * 7) / 5))
  while (days.length < count) {
    day.setDate(day.getDate() + 1)
    const closed = day.getDay() % 6 === 0 || (day.getMonth() === 0 && day.getDate() === 1)
    if (closed) continue
    const open = price * (1 + (chance() - 0.5) * 0.008)
    const close = open * (1 + (chance() - 0.485) * 0.045)
    days.push({
      day: new Date(day),
      open,
      close,
      high: Math.max(open, close) * (1 + chance() * 0.014),
      low: Math.min(open, close) * (1 - chance() * 0.014),
      volume: Math.round(2e5 + 9e5 * chance() ** 2 + 4e7 * Math.abs(close / open - 1)),
    })
    price = close
  }
  return days
}

const euro = (value: number) => `€${value.toFixed(2)}`
const views = ['a paper mill', 'a bakery', 'loading', 'empty'] as const
type View = (typeof views)[number]

function Shares() {
  const [view, setView] = useState<View>('a paper mill')
  const data = useMemo(
    () => ({ 'a paper mill': made(750, 11), 'a bakery': made(750, 77), loading: [], empty: [] }),
    [],
  )
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Candlestick
        label="price of a share, in euro"
        data={data[view]}
        defaultRange={[new Date(2026, 3, 6), new Date(2026, 5, 30)]}
        format={euro}
        loading={view === 'loading'}
        emptyText="nothing was traded yet"
      />
    </div>
  )
}

export default {
  title: 'Candlestick',
  order: 90.4,
  wide: true,
  note: 'Hollow went up, filled went down. Choose the days with the slider: when there are too many, a candle holds a few.',
  code: `<Candlestick label="price of a share" data={[
  { day: '2026-03-09', open: 12, high: 15, low: 11, close: 14, volume: 900 },
  { day: '2026-03-10', open: 14, high: 14.5, low: 12, close: 13, volume: 700 },
]} />`,
  Demo: Shares,
} satisfies Demo
