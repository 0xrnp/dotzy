import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl } from '../toggle'
import { DotMorph, type DotMorphBox, type DotMorphPoint, type DotMorphShape } from '.'

const LOAF =
  'M12 42C6 40 4 34 5 28 7 16 24 9 48 9s41 7 43 19c1 6-1 12-7 14v11c0 3-2 5-5 5H17c-3 0-5-2-5-5V42Zm17-22-7 13 4 2 8-14Zm17-3-7 15 4 2 8-15Zm17 0-7 15 4 2 8-15Zm16 4-7 13 4 2 7-13Z'

/** A bun in the light of the oven, as a picture with colours of its own. */
const BUN = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300">
  <defs>
    <radialGradient id="top" cx=".36" cy=".2" r=".9">
      <stop offset="0" stop-color="#ffe9b8"/><stop offset=".35" stop-color="#eda04a"/>
      <stop offset=".75" stop-color="#a5521f"/><stop offset="1" stop-color="#5b2712"/>
    </radialGradient>
  </defs>
  <path fill="url(#top)" d="M30 190C30 90 120 30 240 30s210 60 210 160c0 50-60 80-210 80S30 240 30 190Z"/>
  <g fill="#fff6dc">
    <ellipse cx="150" cy="110" rx="13" ry="7" transform="rotate(-35 150 110)"/>
    <ellipse cx="215" cy="75" rx="13" ry="7" transform="rotate(20 215 75)"/>
    <ellipse cx="280" cy="115" rx="13" ry="7" transform="rotate(-10 280 115)"/>
    <ellipse cx="340" cy="85" rx="13" ry="7" transform="rotate(40 340 85)"/>
    <ellipse cx="225" cy="150" rx="13" ry="7" transform="rotate(-50 225 150)"/>
    <ellipse cx="365" cy="150" rx="13" ry="7" transform="rotate(15 365 150)"/>
  </g>
</svg>`)}`

const parts = [
  { from: 0, until: 5, color: 'accent' },
  { from: 5, until: 10, color: 'series2' },
  { from: 10, until: 14, color: 'series3' },
]

/** The hours that a dough takes, as three rings. Each one goes on where the last one ends. */
function* hours({ width, height, gap }: DotMorphBox): Generator<DotMorphPoint> {
  const most = Math.min(width, height) * 0.45
  for (const [i, { from, until, color }] of parts.entries()) {
    for (let ring = 0; ring < 4; ring++) {
      const radius = most - i * most * 0.27 - ring * gap
      const count = Math.max(0, Math.floor((2 * Math.PI * radius) / gap))
      for (let k = 0; k < count; k++) {
        const hour = (k / count) * 14
        const angle = (k / count) * 2 * Math.PI - Math.PI / 2
        const isPart = hour >= from && hour < until
        yield {
          x: width / 2 + Math.cos(angle) * radius,
          y: height / 2 + Math.sin(angle) * radius,
          size: isPart ? 0.84 : 0.24,
          color: isPart ? color : 'ink',
        }
      }
    }
  }
}

const shapes: DotMorphShape[] = [
  { text: 'good bread' },
  { text: 'takes\nits time' },
  { path: LOAF, viewBox: '0 0 96 66', label: 'A loaf with four cuts', color: 'series3' },
  { points: hours, label: 'Fourteen hours: five to rise, five to rest, four in the cold' },
  { src: BUN, label: 'A round bun with seeds', color: 'own' },
  { text: 'see you\nat seven' },
]

const weeks = {
  'this week': [42, 38, 51, 47, 66, 92, 74],
  'last week': [30, 44, 40, 58, 61, 70, 88],
  'in the rain': [18, 22, 15, 31, 28, 40, 35],
}
type Week = keyof typeof weeks
const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

const loaves = (sold: readonly number[]) =>
  function* ({ width, height, gap }: DotMorphBox): Generator<DotMorphPoint> {
    const wide = Math.floor((width * 0.09) / gap)
    for (const [day, count] of sold.entries()) {
      const left = ((day + 0.5) * width - (wide - 1) * gap * days.length * 0.5) / days.length
      const tall = Math.round((count / 100) * ((height * 0.9) / gap))
      for (let row = 0; row < tall; row++)
        for (let column = 0; column < wide; column++)
          yield {
            x: left + column * gap,
            y: height - gap - row * gap,
            color: day > 4 ? 'series3' : 'accent',
          }
    }
  }

function DotMorphDemo() {
  const [week, setWeek] = useState<Week>('this week')
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 48, width: '100%' }}>
      <DotMorph shapes={shapes} every={4} />
      <div>
        <DotMorph
          gap={6}
          style={{ height: 220, aspectRatio: 'auto' }}
          shapes={[
            {
              points: loaves(weeks[week]),
              label: `Loaves sold ${week} as seven bars`,
            },
          ]}
        />
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, minmax(0, 1fr))',
            marginBottom: 28,
            textAlign: 'center',
          }}
        >
          {days.map((day, i) => (
            <span key={day}>
              <b>{weeks[week][i]}</b>
              <br />
              {day}
            </span>
          ))}
        </div>
        <SegmentedControl
          label="loaves sold"
          options={Object.keys(weeks).map((value) => ({ value: value as Week, label: value }))}
          value={week}
          onValueChange={setWeek}
        />
      </div>
    </div>
  )
}

export default {
  title: 'DotMorph',
  order: 141.5,
  wide: true,
  note: 'Dots that fly from words to a picture to a chart. Push them aside with the pointer, or press to send a ring through them.',
  code: `<DotMorph every={4} shapes={[{ text: 'good bread' }, { text: 'takes time' }]} />`,
  Demo: DotMorphDemo,
} satisfies Demo
