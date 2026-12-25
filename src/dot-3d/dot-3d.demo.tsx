import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { SegmentedControl } from '../toggle'
import { Dot3D, type Dot3DPoint, type Dot3DShape } from '.'

/** A spiral staircase: two rails, and forty steps between them. */
const stairs: Dot3DPoint[] = Array.from({ length: 40 * 26 }, (_, i) => {
  const step = Math.floor(i / 26)
  const [k, side] = [i % 26, i % 2 ? 1 : -1]
  // The first fourteen of each step are its board, and the others go up along the rails.
  const up = (step + (k < 14 ? 0 : (k - 14 - (k % 2)) / 12)) / 40
  const out = 0.62 * (k < 14 ? k / 6.5 - 1 : side)
  return [Math.cos(up * 14) * out, up * 2.6, Math.sin(up * 14) * out]
})
const shapes: Dot3DShape[] = ['knot', 'cube', 'torus', 'sphere']

function Dot3DDemo() {
  const [shape, setShape] = useState<Dot3DShape>('knot')
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 300px), 1fr))',
        gap: 40,
        width: '100%',
      }}
    >
      <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 20 }}>
        <Dot3D shape={shape} />
        <SegmentedControl
          label="shape"
          options={shapes.map((value) => ({ value, label: value }))}
          value={shape}
          onValueChange={setShape}
        />
      </div>
      <Dot3D points={stairs} label="A spiral staircase" color="series5" />
    </div>
  )
}

export default {
  title: 'Dot3D',
  order: 142.9,
  wide: true,
  note: 'A cube, a sphere, a ring or a knot of dots that turns. The light follows the pointer, a drag or the arrow keys turn it, and one shape goes over into the next. Or points of your own.',
  code: '<Dot3D shape="knot" />\n<Dot3D points={[[0, 0, 0], [0.4, 1, 0.2]]} label="Our model" />',
  Demo: Dot3DDemo,
} satisfies Demo
