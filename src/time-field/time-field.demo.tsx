import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { TimeField } from '.'

function TimeFieldDemo() {
  const [start, setStart] = useState<string | null>('09:30')
  return (
    <div style={{ display: 'grid', gap: 18, width: '100%' }}>
      <TimeField
        label="Deploy window opens"
        value={start}
        onValueChange={setStart}
        min="09:00"
        max="17:00"
        step={15}
        description="Working hours, in quarters."
      />
      <TimeField label="Quiet hours start" defaultValue="22:00" />
      <TimeField
        label="Backup"
        defaultValue="23:30"
        min="09:00"
        max="17:00"
        error="The disk is full at this hour."
      />
      <TimeField label="Fixed by policy" defaultValue="02:00" disabled />
    </div>
  )
}

export default {
  title: 'Time field',
  order: 19.5,
  note: 'The value is always 24 hours. What the visitor sees follows their own settings.',
  code: '<TimeField label="Opens" value={start} onValueChange={setStart} step={15} />',
  Demo: TimeFieldDemo,
} satisfies Demo
