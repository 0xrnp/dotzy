import type { Demo } from '../../site/demo'
import { DotAquarium, type DotAquariumFish } from '.'

const crew: DotAquariumFish[] = [
  { id: 'mina', name: 'Mina, design', kind: 'angel', size: 1.3 },
  { id: 'otto', name: 'Otto, servers', kind: 'puffer', color: 'strain', size: 1.2 },
  { id: 'lena', name: 'Lena, words', kind: 'gold', color: 'good', size: 1.2 },
  { id: 'ravi', name: 'Ravi, on call', kind: 'eel' },
  { id: 'june', name: 'June, support', kind: 'gold', color: 'series4' },
  { id: 'bo', name: 'Bo, on holiday', kind: 'jelly' },
]

function DotAquariumDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 48, width: '100%' }}>
      <DotAquarium />
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px 48px' }}>
        <DotAquarium
          label="The six people of Tidewater"
          fish={crew}
          names
          style={{ flex: '2 1 min(100%, 460px)' }}
        />
        <div style={{ flex: '1 1 240px' }}>
          <h3 style={{ margin: 0, fontSize: 'clamp(26px, 3vw, 36px)', lineHeight: 1.15 }}>
            Six people and a tank
          </h3>
          <p style={{ margin: '14px 0 0', color: 'var(--dz-quiet)' }}>
            Tidewater keeps the lights on for nine small harbours. Come closer, we do not bite. Food
            is welcome.
          </p>
        </div>
      </div>
    </div>
  )
}

export default {
  title: 'DotAquarium',
  order: 146.8,
  wide: true,
  note: 'A school of fish, plants and bubbles in dots. They come to the pointer, and a press drops food. Or let your own team swim in it, with names.',
  code: "<DotAquarium />\n<DotAquarium names fish={[{ id: 'mina', name: 'Mina', kind: 'angel' }]} />",
  Demo: DotAquariumDemo,
} satisfies Demo
