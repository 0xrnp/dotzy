import type { Demo } from '../../site/demo'
import { Multiverse, type MultiverseUniverse } from '.'

const projects: MultiverseUniverse[] = [
  { id: 'lantern', name: 'Lantern', size: 1.5, content: 'A map of everything that runs at night.' },
  { id: 'harbour', name: 'Harbour', kind: 'planets', content: 'Finds a free berth for a boat.' },
  { id: 'loom', name: 'Loom', kind: 'lattice', content: 'Weaves many small files into one.' },
  { id: 'tide', name: 'Tide', kind: 'pulse', content: 'Tells the birds when the water leaves.' },
  {
    id: 'moss',
    name: 'Moss',
    kind: 'clouds',
    color: 'good',
    content: 'Grows a garden from a log.',
  },
  { id: 'knots', name: 'Knots', kind: 'knot', content: 'Learns a knot from one photograph.' },
]

function MultiverseDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 48, width: '100%' }}>
      <Multiverse />
      <div>
        <h3 style={{ margin: 0, fontSize: 'clamp(26px, 3vw, 36px)', lineHeight: 1.15 }}>
          Six projects, six worlds
        </h3>
        <p style={{ margin: '14px 0 20px', color: 'var(--dz-quiet)' }}>
          Go into one to read about it.
        </p>
        <Multiverse label="Projects" universes={projects} />
      </div>
    </div>
  )
}

export default {
  title: 'Multiverse',
  order: 148.4,
  wide: true,
  note: 'Universes that float as bubbles, each with laws of its own. Press one to go in, and once more to leave. Make them your projects, with a name and something to read inside.',
  code: "<Multiverse />\n<Multiverse universes={[{ id: 'tide', name: 'Tide', kind: 'pulse', content: 'About it' }]} />",
  Demo: MultiverseDemo,
} satisfies Demo
