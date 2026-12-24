import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Status } from '../status'
import { RollingNumber, Stat } from '.'

const rupees: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}
const steps = [
  { orders: 98, money: 98400, drift: 4.2, change: 'up 12 since this morning' },
  { orders: 1204, money: 1250000, drift: -0.7, change: 'up 1,106 since this morning' },
  { orders: 7, money: 640, drift: -12.45, change: 'down 1,197 since this morning' },
]

function StatDemo() {
  const [step, setStep] = useState(0)
  const now = steps[step % steps.length] ?? { orders: 0, money: 0, drift: 0, change: '' }
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px 40px', width: '100%' }}>
      <Stat label="orders today" value={now.orders} change={now.change} />
      <Stat label="taken today" value={now.money} format={rupees} locale="en-IN">
        <Status signal="live">updating</Status>
      </Stat>
      <Stat label="drift" value={now.drift} format={{ maximumFractionDigits: 2 }} />
      <p style={{ width: '100%', margin: 0 }}>
        in the queue: <RollingNumber value={now.orders * 3} />
      </p>
      <Button onClick={() => setStep((s) => s + 1)}>change the numbers</Button>
    </div>
  )
}

export default {
  title: 'Stat',
  order: 82,
  note: 'A number worth watching. Its digits roll, and it is read as one number.',
  code: '<Stat label="orders today" value={orders} />',
  Demo: StatDemo,
} satisfies Demo
