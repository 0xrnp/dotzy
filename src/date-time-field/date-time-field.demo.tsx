import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Form } from '../form'
import { DateTimeField } from '.'

const at = (date: number, hour: number, minute = 0) => new Date(2027, 2, date, hour, minute)
const sunday = (date: Date) => date.getDay() === 0
const answer = () => new Promise<void>((done) => setTimeout(done, 700))

function DateTimeFieldDemo() {
  const [collected, setCollected] = useState<Date | null>(at(8, 10, 30))
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 14, width: '100%' }}>
      <Form onSubmit={answer} submitLabel="Book the van" busyLabel="Booking" doneLabel="Booked">
        <DateTimeField
          label="collect the van"
          name="collect"
          value={collected}
          onValueChange={setCollected}
          min={at(8, 9)}
          max={at(27, 17)}
          step={15}
          disabledDates={sunday}
          description="From 8 March at 9:00 on, never on a Sunday."
          required
        />
        <DateTimeField
          label="bring it back"
          name="return"
          min={collected ?? at(8, 9)}
          step={15}
          description="Any time after that."
          clearable
        />
      </Form>
      <DateTimeField label="last seen" defaultValue={at(14, 21, 7)} locale="fr-FR" disabled />
      <DateTimeField
        label="reminder"
        defaultValue={at(5, 8)}
        error="This has passed. Choose a later time."
        clearable
      />
    </div>
  )
}

export default {
  title: 'Date and time',
  order: 51.3,
  note: 'One moment, from a day and a time. On the first day it knows which times are too early.',
  code: '<DateTimeField label="collect the van" min={opens} step={15} onValueChange={setStart} />',
  Demo: DateTimeFieldDemo,
} satisfies Demo
