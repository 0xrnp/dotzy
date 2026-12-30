import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { DurationField, writeDuration } from '.'

function DurationFieldDemo() {
  const [seconds, setSeconds] = useState<number | null>(5400)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 18, width: '100%' }}>
      <DurationField
        label="Estimate"
        value={seconds}
        onValueChange={setSeconds}
        min={900}
        max={28800}
        step={900}
        description="Try 90, 1:30, 1.5h or 2 hours. Arrows change the part at the cursor."
      />
      <output>
        {seconds === null
          ? 'No estimate yet.'
          : `${seconds} seconds, or ${writeDuration(seconds, { display: 'long', locale: 'en-GB' })}.`}
      </output>
      <DurationField
        label="Request times out after"
        defaultValue={45}
        units={['minutes', 'seconds']}
        bareUnit="seconds"
        description="A number alone counts seconds."
      />
      <DurationField
        label="Keep backups for"
        defaultValue={1036800}
        units={['days', 'hours']}
        display="long"
        error="The plan keeps them for 7 days."
      />
      <DurationField label="Session" defaultValue={1800} disabled />
    </div>
  )
}

export default {
  title: 'DurationField',
  order: 19.6,
  note: 'How long something takes, typed in the way people write it. It is written back in one way, and the value is in seconds.',
  code: '<DurationField label="Estimate" value={seconds} onValueChange={setSeconds} step={900} />',
  Demo: DurationFieldDemo,
} satisfies Demo
