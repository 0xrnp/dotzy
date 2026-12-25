import type { Demo } from '../../site/demo'
import { Particles } from '../particles'
import { type SolarBody, SolarSystem } from '.'

const bakery: SolarBody[] = [
  { id: 'mill', name: 'The mill', size: 0.6, content: 'Rye and wheat from nine farms.' },
  {
    id: 'harbour',
    name: 'Harbour shop',
    size: 2,
    moons: 2,
    color: 'good',
    content: 'Open from five, for whoever comes in with the boats.',
  },
  { id: 'school', name: 'School kitchen', size: 1, content: 'Four hundred rolls before eight.' },
  {
    id: 'market',
    name: 'Market stall',
    size: 3,
    rings: true,
    color: 'series5',
    content: 'Saturdays only. The seed loaf is gone by ten.',
  },
]

function SolarSystemDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 48, width: '100%' }}>
      <Particles pattern="stars" count={150} speed={0.4}>
        <SolarSystem />
      </Particles>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px 48px' }}>
        <div style={{ flex: '1 1 260px' }}>
          <h3 style={{ margin: 0, fontSize: 'clamp(26px, 3vw, 36px)', lineHeight: 1.15 }}>
            Everything turns around one oven
          </h3>
          <p style={{ margin: '14px 0 0', color: 'var(--dz-quiet)' }}>
            Small Hours is a bakery with a mill, two shops and a stall. Press one to go there.
          </p>
        </div>
        <SolarSystem
          label="The bakery and its shops"
          center="The oven"
          bodies={bakery}
          color="series3"
          names
          style={{ flex: '2 1 min(100%, 480px)' }}
        />
      </div>
    </div>
  )
}

export default {
  title: 'SolarSystem',
  order: 142.7,
  wide: true,
  note: 'Our solar system in dots, without a single prop, or one of your own: a product and its parts, a team, your projects. Drag to turn it, press a planet to go there.',
  code: "<SolarSystem />\n<SolarSystem center=\"me\" names bodies={[{ id: 'blog', name: 'Blog', content: 'Forty posts.' }]} />",
  Demo: SolarSystemDemo,
} satisfies Demo
