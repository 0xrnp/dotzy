import type { Demo } from '../../site/demo'
import { WireCloth } from '.'

/** A sun over two waves, for a flag. */
const harbour =
  'M12 3a4.2 4.2 0 1 1 0 8.4 4.2 4.2 0 0 1 0-8.4zM1 14.6c2-1.9 3.7-1.9 5.5 0s3.700 1.900 5.500 0 3.700-1.900 5.500 0 3.500 1.900 5.500 0v2.300c-2 1.900-3.700 1.900-5.500 0s-3.700-1.900-5.500 0-3.700 1.900-5.500 0-3.500-1.900-5.500 0zM1 19.400c2-1.900 3.700-1.900 5.500 0s3.700 1.900 5.500 0 3.700-1.900 5.500 0 3.500 1.900 5.500 0v2.300c-2 1.900-3.700 1.900-5.500 0s-3.700-1.900-5.500 0-3.700 1.900-5.500 0-3.500-1.900-5.500 0z'

function WireClothDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 40, width: '100%' }}>
      <WireCloth shape={{ text: 'Back at two' }} />
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 320px), 1fr))',
          alignItems: 'center',
          gap: 32,
        }}
      >
        <WireCloth
          hang="side"
          color="series5"
          shape={{ path: harbour, label: 'Flag of the harbour, a sun over two waves' }}
        />
        <WireCloth hang="corners" label="A net to dry" wind={0.6} />
      </div>
    </div>
  )
}

export default {
  title: 'WireCloth',
  order: 143.6,
  wide: true,
  note: 'A cloth of dotted wires in the wind. Pull it and let go: it swings, and a light runs through its threads. It carries words or a picture, on a rail, on a pole or by two corners.',
  code: "<WireCloth shape={{ text: 'Back at two' }} />\n<WireCloth hang=\"side\" shape={{ src: '/flag.svg', label: 'Our flag', color: 'own' }} />",
  Demo: WireClothDemo,
} satisfies Demo
