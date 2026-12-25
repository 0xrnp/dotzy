import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { BarChart } from '.'

const orders = [
  { month: 'Jan', web: 420, shop: 310, phone: 120 },
  { month: 'Feb', web: 460, shop: 290, phone: 110 },
  { month: 'Mar', web: 540, shop: 330, phone: 96 },
  { month: 'Apr', web: 610, shop: 280, phone: 90 },
  { month: 'May', web: 580, shop: 340, phone: 72 },
  { month: 'Jun', web: 690, shop: 360, phone: 64 },
  { month: 'Jul', web: 760, shop: 330, phone: 58 },
  { month: 'Aug', web: 820, shop: 390, phone: 40 },
]
const later = orders.map(({ month, web, shop, phone }, i) => ({
  month,
  web: Math.round(web * (0.5 + 0.12 * i)),
  shop: Math.round(shop * (1.3 - 0.1 * i)),
  phone: phone + 90,
}))
const ways = [
  { key: 'web' as const, label: 'website' },
  { key: 'shop' as const, label: 'shop' },
  { key: 'phone' as const, label: 'phone' },
]

const answers = [
  { question: 'It was easy to find what I needed', yes: 61, partly: 27, no: 12 },
  { question: 'The answer came quickly', yes: 44, partly: 30, no: 31 },
  { question: 'I would tell a friend about it', yes: 72, partly: 20, no: 9 },
  { question: 'The bill was clear', yes: 38, partly: 41, no: 22 },
  { question: 'Delivery', yes: 80, partly: 11, no: null },
]

const money = [
  { quarter: 'Q1', sales: 62, services: 18, pay: -41, rent: -12 },
  { quarter: 'Q2', sales: 71, services: 24, pay: -44, rent: -12 },
  { quarter: 'Q3', sales: 38, services: 21, pay: -47, rent: -13 },
  { quarter: 'Q4', sales: 88, services: 30, pay: -49, rent: -13 },
]

const views = ['grouped', 'stacked', 'share', 'other year', 'loading', 'empty'] as const

function Orders() {
  const [view, setView] = useState<(typeof views)[number]>('stacked')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <BarChart
        label="orders a month, by the way they came in"
        data={view === 'empty' || view === 'loading' ? [] : view === 'other year' ? later : orders}
        x="month"
        kind={view === 'grouped' || view === 'share' ? view : 'stacked'}
        series={ways}
        totals
        loading={view === 'loading'}
        emptyText="no orders yet"
      />
    </div>
  )
}

export default {
  title: 'BarChart',
  order: 90.2,
  wide: true,
  note: 'Beside each other to compare values, on top of each other to compare sums, or every stack as 100%. Each part has dots of its own, so it can be told apart without its colour.',
  code: `<BarChart label="orders a month" data={rows} x="month" kind="stacked" totals
  series={[{ key: 'web', label: 'website' }, { key: 'shop', label: 'shop' }]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Orders />
      <BarChart
        label="what 105 visitors said"
        data={answers}
        x="question"
        kind="share"
        horizontal
        totals
        totalLabel="answers"
        series={[
          { key: 'yes', label: 'yes', color: 'good' },
          { key: 'partly', label: 'partly' },
          { key: 'no', label: 'no', color: 'series4' },
        ]}
      />
      <BarChart
        label="money in and out, in lakh"
        data={money}
        x="quarter"
        kind="stacked"
        totals
        totalLabel="left over"
        height={220}
        series={[
          { key: 'sales', label: 'sales', signal: 'live' },
          { key: 'services', label: 'services' },
          { key: 'pay', label: 'pay' },
          { key: 'rent', label: 'rent' },
        ]}
      />
    </div>
  ),
} satisfies Demo
