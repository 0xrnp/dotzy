import type { Demo } from '../../site/demo'
import { DotPet } from '.'

function DotPetDemo() {
  return (
    <div style={{ display: 'grid', gap: 40, width: '100%', paddingTop: 40 }}>
      <div style={{ display: 'flex', gap: 40, alignItems: 'end' }}>
        <DotPet name="Miso" />
        <DotPet mood="busy" />
        <DotPet mood="worried" />
        <DotPet mood="happy" />
        <DotPet mood="asleep" />
      </div>
      <DotPet walks />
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
