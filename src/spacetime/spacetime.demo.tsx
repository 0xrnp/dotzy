import type { Demo } from '../../site/demo'
import { Spacetime } from '.'

export default {
  title: 'Spacetime',
  order: 148.5,
  wide: true,
  note: 'Gravity as a sheet of dots that heavy things press down. Press it to drop a planet and watch it go around. When two meet, the sheet shakes.',
  code: '<Spacetime />\n<Spacetime planets={5} color="accent" onMeet={() => setMet(met + 1)} />',
  Demo: () => <Spacetime />,
} satisfies Demo
