import type { Demo } from '../../site/demo'
import { DotLoader, type DotLoaderShape } from '.'

const jobs: { shape: DotLoaderShape; text: string }[] = [
  { shape: 'wave', text: 'Reading the tide gauges' },
  { shape: 'orbit', text: 'Finding harbours near you' },
  { shape: 'grid', text: 'Drawing the chart' },
  { shape: 'snake', text: 'Packing it for your phone' },
  {
    shape: 'pulse',
    text: 'Waiting for the buoy at Marrow Point, which answers when it feels like it',
  },
]

function DotLoaderDemo() {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 32, width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '24px 44px', alignItems: 'center' }}>
        {jobs.map(({ shape }) => (
          <DotLoader key={shape} shape={shape} size={56} label={`A loader called ${shape}`} />
        ))}
      </div>
      <ul style={{ display: 'grid', gap: 12, margin: 0, padding: 0, listStyle: 'none' }}>
        {jobs.map(({ shape, text }) => (
          <li
            key={shape}
            style={{ display: 'grid', gridTemplateColumns: '24px minmax(0, 1fr)', gap: 14 }}
          >
            <DotLoader shape={shape} label="" style={{ alignSelf: 'start', marginTop: 3 }} />
            {text}
          </li>
        ))}
      </ul>
      <p style={{ margin: 0 }}>
        In a line of text, <DotLoader size={18} label="" /> in green{' '}
        <DotLoader shape="snake" size={18} color="good" label="" /> and in a colour of your own{' '}
        <DotLoader shape="orbit" size={18} color="#8b7cf6" label="" />.
      </p>
    </div>
  )
}

export default {
  title: 'DotLoader',
  order: 144,
  note: 'Five small loaders. They move before any script has loaded. With reduced motion they only get lighter and darker.',
  code: '<DotLoader shape="snake" label="Loading the chart" />',
  Demo: DotLoaderDemo,
} satisfies Demo
