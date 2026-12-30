import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { DatePicker } from '../date-picker'
import { Form } from '../form'
import { type Recurrence, RecurrenceField, toRRule } from '.'

const answer = () => new Promise<void>((done) => setTimeout(done, 700))
const MEETING: Recurrence = {
  start: '2027-03-09',
  every: 2,
  unit: 'week',
  weekdays: ['TU'],
  end: { until: '2027-06-08' },
}
const BACKUP: Recurrence = {
  start: '2027-01-31',
  every: 1,
  unit: 'month',
  on: { nth: -1, weekday: 'FR' },
}

function RecurrenceFieldDemo() {
  const [first, setFirst] = useState<Date | null>(new Date(2027, 2, 9))
  const [meeting, setMeeting] = useState<Recurrence | null>(MEETING)
  const [backup, setBackup] = useState<Recurrence | null>(BACKUP)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 28, width: '100%' }}>
      <Form onSubmit={answer} submitLabel="Plan the meeting" busyLabel="Planning" doneLabel="Done">
        <DatePicker label="first meeting" value={first} onValueChange={setFirst} />
        <RecurrenceField
          label="tide table review"
          name="repeats"
          start={first ?? undefined}
          value={meeting}
          onValueChange={setMeeting}
        />
      </Form>
      <div>
        <RecurrenceField label="backup of the photos" value={backup} onValueChange={setBackup} />
        <code style={{ overflowWrap: 'anywhere' }}>{toRRule(backup) || 'no rule'}</code>
      </div>
    </div>
  )
}

export default {
  title: 'RecurrenceField',
  order: 51.4,
  note: 'How often something happens, with the next dates. nextDates and toRRule read the same value.',
  code: '<RecurrenceField label="tide table review" value={rule} onValueChange={setRule} />',
  Demo: RecurrenceFieldDemo,
} satisfies Demo
