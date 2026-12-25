import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Select } from '../select'
import { WallClock, type WallClockFace, type WallClockShape } from '.'

const shapes: WallClockShape[] = [
  'round',
  'square',
  'octagon',
  'oval',
  'arch',
  'flower',
  'sunburst',
  'cuckoo',
  'watch',
]
const faces: WallClockFace[] = ['numbers', 'quarters', 'roman', 'marks', 'dots']

const wall = [
  { name: 'Bhubaneswar', zone: 'Asia/Kolkata', shape: 'sunburst', face: 'marks', color: 'strain' },
  { name: 'Lisbon', zone: 'Europe/Lisbon', shape: 'octagon', face: 'roman', color: 'accent' },
  { name: 'Osaka', zone: 'Asia/Tokyo', shape: 'square', face: 'quarters', color: 'good' },
  { name: 'New York', zone: 'America/New_York', shape: 'flower', face: 'dots', color: 'accent' },
] as const

function WallClockDemo() {
  const [shape, setShape] = useState<WallClockShape>('round')
  const [face, setFace] = useState<WallClockFace>('numbers')
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 40, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '32px 64px', alignItems: 'start' }}>
        <WallClock shape={shape} face={face} size={300} />
        <WallClock shape="arch" face="roman" pendulum color="good" size={230} />
        <WallClock shape="cuckoo" face="roman" pendulum color="strain" size={300} />
        <WallClock shape="watch" face="marks" size={340} />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 32px' }}>
        <Select
          label="shape"
          options={shapes.map((value) => ({ value, label: value }))}
          value={shape}
          onValueChange={(value) => setShape(value as WallClockShape)}
        />
        <Select
          label="face"
          options={faces.map((value) => ({ value, label: value }))}
          value={face}
          onValueChange={(value) => setFace(value as WallClockFace)}
        />
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '32px 48px', alignItems: 'end' }}>
        {wall.map(({ name, zone, ...look }) => (
          <div key={zone} style={{ display: 'grid', gap: 10, justifyItems: 'center' }}>
            <WallClock timeZone={zone} size={150} {...look} />
            <span>{name}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default {
  title: 'WallClock',
  order: 140.5,
  wide: true,
  note: 'A real clock with hands that tick, in nine shapes and with five faces. Hang a pendulum under it if you like, or press the house and call its cuckoo.',
  code: '<WallClock shape="octagon" face="roman" timeZone="Europe/Lisbon" />\n<WallClock shape="cuckoo" pendulum />',
  Demo: WallClockDemo,
} satisfies Demo
