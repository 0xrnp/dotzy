import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Stat } from '../stat'
import { CountUp } from '.'

const steps = [
  { readers: 48210, given: 1250000, waiting: 98 },
  { readers: 48217, given: 1251500, waiting: 104 },
  { readers: 48222, given: 990400, waiting: 1012 },
  { readers: 48231, given: 990400, waiting: 7 },
]
const rupees: Intl.NumberFormatOptions = {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
}

function CountUpDemo() {
  const [step, setStep] = useState(0)
  const now = steps[step % steps.length] ?? { readers: 0, given: 0, waiting: 0 }
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <p style={{ margin: 0 }}>
        <CountUp
          value={now.readers}
          style={{ fontSize: '3.5em', fontWeight: 'var(--dz-weight-strong)' }}
        />
        <br />
        people read it on paper
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px 40px' }}>
        <Stat count label="given so far" value={now.given} format={rupees} locale="en-IN" />
        <Stat count label="in the queue" value={now.waiting} change="of 1,500 places" />
        <Stat
          count
          label="pages printed"
          value={now.readers * 212}
          format={{ notation: 'compact', maximumFractionDigits: 1 }}
        />
      </div>
      <Button
        variant="quiet"
        style={{ justifySelf: 'start' }}
        onClick={() => setStep((s) => s + 1)}
      >
        a new day
      </Button>
    </div>
  )
}

export default {
  title: 'CountUp',
  order: 82.2,
  note: 'Counts when it comes into view, and rolls when the number changes. It has its final width from the start, and is read as one number.',
  code: '<CountUp value={48210} />',
  Demo: CountUpDemo,
} satisfies Demo
