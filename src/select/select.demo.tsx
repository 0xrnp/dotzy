import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Select } from '.'

const regions = [
  { value: 'mumbai', label: 'Mumbai' },
  { value: 'singapore', label: 'Singapore' },
  { value: 'frankfurt', label: 'Frankfurt' },
  { value: 'virginia', label: 'Virginia', disabled: true },
]
const zones = Array.from({ length: 30 }, (_, i) => ({ value: `z${i}`, label: `Zone ${i + 1}` }))

function SelectDemo() {
  const [region, setRegion] = useState('mumbai')
  return (
    <>
      <Select label="Region" options={regions} value={region} onValueChange={setRegion} />
      <Select label="Zone, a long list" options={zones} />
      <Select
        label="Plan"
        options={[{ value: 'long', label: 'A plan with a name much too long for this field' }]}
        defaultValue="long"
      />
      <Select label="Replica" options={[]} emptyText="No replicas yet" />
      <Select label="Locked" options={regions} defaultValue="mumbai" disabled />
      <Select
        label="Backup region"
        options={regions}
        description="Copies are kept here for 30 days."
        required
      />
      <Select
        label="Failover"
        options={regions}
        defaultValue="mumbai"
        error="Choose a region other than the main one."
      />
    </>
  )
}

export default {
  title: 'Select',
  order: 24,
  note: 'A field with a list. Arrows, Enter, Escape and typing all work.',
  code: '<Select label="Region" options={regions} value={region} onValueChange={setRegion} />',
  Demo: SelectDemo,
} satisfies Demo
