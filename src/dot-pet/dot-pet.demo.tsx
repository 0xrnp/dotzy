import type { Demo } from '../../site/demo'
import { DotPet, type DotPetKind, type DotPetMood } from '.'

const kinds: DotPetKind[] = ['cat', 'dog', 'bird', 'frog']
const moods: (DotPetMood | undefined)[] = [undefined, 'busy', 'worried', 'happy', 'asleep']

function DotPetDemo() {
  return (
    <div style={{ display: 'grid', gap: 40, width: '100%', paddingTop: 40 }}>
      {kinds.map((kind) => (
        <div key={kind} style={{ display: 'flex', gap: 40, alignItems: 'end' }}>
          {moods.map((mood) => (
            <DotPet key={mood ?? ''} kind={kind} mood={mood} />
          ))}
        </div>
      ))}
      {kinds.map((kind) => (
        <DotPet key={kind} kind={kind} walks />
      ))}
    </div>
  )
}

export default {
  title: 'DotPet',
  order: 146.7,
  wide: true,
  note: 'x',
  code: '<DotPet name="Miso" />',
  Demo: DotPetDemo,
} satisfies Demo
