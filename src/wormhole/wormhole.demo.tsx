import type { Demo } from '../../site/demo'
import { Wormhole } from '.'

export default {
  title: 'Wormhole',
  order: 148.7,
  wide: true,
  note: 'Two skies joined by a tunnel, with stars that fall through it. Turn it by hand to look down, and press it to send light to the other side.',
  code: "<Wormhole />\n<Wormhole colors={['accent', 'good']} onArrive={() => setSent(sent + 1)} />",
  Demo: () => <Wormhole />,
} satisfies Demo
