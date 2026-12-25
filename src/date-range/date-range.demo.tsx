import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { DayRange } from '../calendar'
import { DateRangeField, type DateShortcut } from '.'

const shortcuts: DateShortcut[] = [
  { label: 'today', from: 0 },
  { label: 'last 7 days', from: -6 },
  { label: 'last 30 days', from: -29 },
  { label: 'last 90 days', from: -89 },
]
const day = (month: number, date: number) => new Date(2027, month, date)

function DateRangeDemo() {
  const [period, setPeriod] = useState<DayRange | null>(null)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      <DateRangeField
        label="visits from"
        value={period}
        onValueChange={setPeriod}
        shortcuts={shortcuts}
        max={new Date()}
        placeholder="all of them"
        clearable
      />
      <DateRangeField
        label="exhibition"
        defaultValue={[day(5, 24), day(8, 2)]}
        description="It hangs in the hall for this long."
        required
      />
      <DateRangeField
        label="leave"
        defaultValue={[day(6, 5), day(6, 30)]}
        error="You have 12 days left, and this takes 20."
      />
      <DateRangeField label="school holidays" defaultValue={[day(6, 1), day(7, 14)]} disabled />
    </div>
  )
}

export default {
  title: 'Date range',
  order: 51.2,
  note: 'Two days in one field. Give shortcuts as data, counted from today.',
  code: '<DateRangeField label="visits" shortcuts={[{ label: \'last 7 days\', from: -6 }]} />',
  Demo: DateRangeDemo,
} satisfies Demo
