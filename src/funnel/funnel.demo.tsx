import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Funnel } from '.'

const steps = (values: readonly (number | null)[]) =>
  ['opened the shop', 'looked at a product', 'put it in the basket', 'went to pay', 'paid'].map(
    (label, i) => ({ key: label, label, value: values[i] }),
  )

const weeks = {
  'this week': steps([12_480, 7_920, 3_310, 1_870, 1_540]),
  'last week': steps([9_200, 6_900, 4_450, 2_100, 890]),
  'one missing': steps([12_480, 7_920, null, 1_870, 1_540]),
  loading: [],
  empty: [],
}
type Week = keyof typeof weeks

function Shop() {
  const [week, setWeek] = useState<Week>('this week')
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={(Object.keys(weeks) as Week[]).map((value) => ({ value, label: value }))}
        value={week}
        onValueChange={setWeek}
      />
      <Funnel
        label="visitors of the shop"
        steps={weeks[week]}
        live={week === 'this week'}
        loading={week === 'loading'}
        emptyText="nobody came yet"
      />
    </div>
  )
}

export default {
  title: 'Funnel',
  order: 42.5,
  note: 'With live, dots rain through the steps, and those that do not go on hit the side and fall out.',
  code: `<Funnel label="visitors of the shop" live
  steps={[{ key: 'open', label: 'opened', value: 12480 }, { key: 'paid', label: 'paid', value: 1540 }]} />`,
  Demo: () => (
    <div style={{ display: 'grid', gap: 40, width: '100%', minWidth: 0 }}>
      <Shop />
      <Funnel
        label="people who tried the garden app"
        color="good"
        steps={[
          { key: 'mail', label: 'got a letter', value: 400 },
          { key: 'join', label: 'joined', value: 120 },
          { key: 'friends', label: 'with the friends they brought', value: 210 },
        ]}
      />
    </div>
  ),
} satisfies Demo
