import type { Demo } from '../../site/demo'
import { Supernova } from '.'

export default {
  title: 'Supernova',
  order: 148.6,
  wide: true,
  note: 'A star that burns until you press it. It falls in on itself, blows up and leaves a pulsar in a cloud of threads. Press again and it all runs back into a star.',
  code: '<Supernova />\n<Supernova exploded={launched} color="accent" onExplodedChange={setLaunched} />',
  Demo: () => <Supernova />,
} satisfies Demo
