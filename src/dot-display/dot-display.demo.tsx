import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl } from '../toggle'
import { DotClock, DotDisplay } from '.'

const gates = {
  boarding: { text: 'Gate 14 boarding', color: 'good' },
  last: { text: 'Gate 14 last call', color: 'accent' },
  delayed: { text: 'Delayed 25 min', color: 'strain' },
} as const
type Gate = keyof typeof gates
const gateNames = Object.keys(gates) as Gate[]

const cities = [
  { name: 'Bhubaneswar', zone: 'Asia/Kolkata' },
  { name: 'Lisbon', zone: 'Europe/Lisbon' },
  { name: 'Osaka', zone: 'Asia/Tokyo' },
]

function DotDisplayDemo() {
  const [gate, setGate] = useState<Gate>('boarding')
  const [orders, setOrders] = useState(1284)
  useEffect(() => {
    const timer = setInterval(() => setOrders((n) => n + 1), 2300)
    return () => clearInterval(timer)
  }, [])
  const { text, color } = gates[gate]
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 28, width: '100%' }}>
      <DotDisplay size={8} color={color} columns={118}>
        {text}
      </DotDisplay>
      <SegmentedControl
        label="flight to Osaka"
        options={gateNames.map((value) => ({ value, label: value }))}
        value={gate}
        onValueChange={setGate}
        style={{ maxWidth: 420 }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px 48px', alignItems: 'end' }}>
        <DotClock seconds hour12={false} size={7} />
        <DotDisplay size={5} columns={90}>
          The last tram leaves at 00:42 from the stop behind the library.
        </DotDisplay>
        <DotDisplay size={4}>{`${orders.toLocaleString('en')} orders`}</DotDisplay>
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px 40px' }}>
        {cities.map(({ name, zone }) => (
          <div key={zone}>
            <DotClock timeZone={zone} hour12={false} size={4} />
            <div>{name}</div>
          </div>
        ))}
        <div>
          <DotClock timeZone="America/New_York" hour12 size={4} />
          <div>New York</div>
        </div>
      </div>
    </div>
  )
}

export default {
  title: 'DotDisplay, DotClock',
  order: 140,
  wide: true,
  note: 'Words, numbers and the time on a display of dots. A new text comes in a wave, a new second turns only its own dots, and what is too long runs past until you point at it.',
  code: '<DotDisplay color="good">Gate 14 boarding</DotDisplay>\n<DotClock timeZone="Asia/Kolkata" seconds />',
  Demo: DotDisplayDemo,
} satisfies Demo
