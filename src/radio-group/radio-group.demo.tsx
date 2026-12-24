import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '.'

const plans = [
  { value: 'free', label: 'Free', description: 'One project, sleeps when nobody is looking.' },
  { value: 'team', label: 'Team', description: 'Ten projects and shared logs.' },
  { value: 'scale', label: 'Scale', description: 'Not sold in your country yet.', disabled: true },
]
const sizes = ['small', 'medium', 'large'].map((value) => ({ value, label: value }))

function RadioGroupDemo() {
  const [plan, setPlan] = useState('team')
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <RadioGroup label="Plan" options={plans} value={plan} onValueChange={setPlan} />
      <RadioGroup label="Machine" options={sizes} direction="row" required />
      <RadioGroup
        label="Who can see a preview of a branch that has not been merged"
        options={[
          { value: 'team', label: 'My team' },
          { value: 'all', label: 'Anyone with the link' },
        ]}
        error="Choose one before the next deploy."
      />
      <RadioGroup label="Region" options={sizes} defaultValue="small" direction="row" disabled />
    </div>
  )
}

export default {
  title: 'Radio group',
  order: 15,
  note: 'One of a few. Options that explain themselves read as rows.',
  code: '<RadioGroup label="Plan" options={plans} value={plan} onValueChange={setPlan} />',
  Demo: RadioGroupDemo,
} satisfies Demo
