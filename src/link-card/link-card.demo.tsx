import type { Demo } from '../../site/demo'
import { scene } from '../gallery/scene'
import { LinkCard } from '.'

const hills = scene({
  ...{ width: 800, height: 600, sun: [0.6, 0.3], seed: 2.7 },
  ...{ sky: '#10131f', light: '#f1e3c4', land: '#7f8fc7' },
})

export default {
  title: 'LinkCard',
  order: 122.2,
  note: 'One link, and the whole card can be pressed. The text can still be selected.',
  code: '<LinkCard href="https://…" title="The lamp that counts" site="keeper.example" picture={{ src }} />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 16, width: '100%', minWidth: 0 }}>
      <LinkCard
        href="#lamp"
        title="The lamp that counts its own hours"
        description="A keeper built a meter into the lamp room in 1911, and it still runs. What it took to keep one small machine honest for more than a century."
        site="keeper.example"
        picture={{ src: hills }}
      />
      <LinkCard
        href="#leases"
        title="Leases, clocks and other things that lie"
        site="notes.example"
      />
    </div>
  ),
} satisfies Demo
