import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { BlackHole } from '.'

function BlackHoleDemo() {
  const [eaten, setEaten] = useState(0)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      <BlackHole onSwallow={() => setEaten((count) => count + 1)} />
      <p role="status" style={{ margin: 0, color: 'var(--dz-quiet)' }}>
        {eaten === 0
          ? 'Drag to turn it. Press anywhere to throw a star at it.'
          : `It has swallowed ${eaten} ${eaten === 1 ? 'star' : 'stars'}.`}
      </p>
    </div>
  )
}

export default {
  title: 'BlackHole',
  order: 148,
  wide: true,
  note: 'A ring of gas that spirals into the dark, and light that bends around it. Turn it by hand, and throw a star at it to see it torn apart.',
  code: '<BlackHole />\n<BlackHole color="accent" sky={false} onSwallow={() => setEaten(eaten + 1)} />',
  Demo: BlackHoleDemo,
} satisfies Demo
