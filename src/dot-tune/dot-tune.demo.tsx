import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Slider } from '../slider'
import { DotTune, type TuneNote } from '.'

/** Rain on a tin roof, in A minor. */
const rain: TuneNote[] = [
  { step: 0, note: 69, length: 1 },
  { step: 1, note: 72, length: 1 },
  { step: 2, note: 76, length: 2 },
  { step: 4, note: 74, length: 1 },
  { step: 5, note: 71, length: 1 },
  { step: 6, note: 69, length: 2 },
  { step: 9, note: 65, length: 1 },
  { step: 10, note: 69, length: 2 },
  { step: 12, note: 68, length: 1 },
  { step: 13, note: 71, length: 1 },
  { step: 14, note: 69, length: 2 },
]

function Kept() {
  const [tune, setTune] = useState(rain)
  const [tempo, setTempo] = useState(84)
  return (
    <div>
      <DotTune
        label="Rain, a tune in A minor"
        value={tune}
        onValueChange={setTune}
        tempo={tempo}
        scale="minor"
        home={57}
        defaultSound="bell"
        microphone={false}
        color="good"
        loop
      />
      <Slider label="Beats a minute" min={50} max={180} value={tempo} onValueChange={setTempo} />
    </div>
  )
}

const DotTuneDemo = () => (
  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 56, width: '100%' }}>
    <DotTune label="Your tune" />
    <Kept />
  </div>
)

export default {
  title: 'DotTune',
  order: 147.5,
  wide: true,
  note: 'Hum or whistle. It writes the tune down in dots, finds chords for it, and plays its own version. Only the notes are kept, never the sound.',
  code: `const [tune, setTune] = useState([
  { step: 0, note: 60, length: 1 },
  { step: 1, note: 64, length: 1 },
  { step: 2, note: 67, length: 2 },
])

<DotTune value={tune} onValueChange={setTune} scale="major" defaultTempo={96} />`,
  Demo: DotTuneDemo,
} satisfies Demo
