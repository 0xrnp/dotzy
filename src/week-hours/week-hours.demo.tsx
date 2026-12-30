import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Form } from '../form'
import { WeekHours, type WeekHoursValue, writeHours } from '.'

const day = [
  { from: '09:00', to: '12:30' },
  { from: '13:30', to: '18:00' },
]
const SHOP: WeekHoursValue = {
  MO: [],
  TU: day,
  WE: day,
  TH: day,
  FR: [{ from: '18:00', to: '01:00' }],
  SA: [{ from: '10:00', to: '16:00' }],
  SU: [],
}
const save = () => new Promise<void>((done) => setTimeout(done, 700))

function WeekHoursDemo() {
  const [hours, setHours] = useState<WeekHoursValue>(SHOP)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 28, width: '100%' }}>
      <Form onSubmit={save} submitLabel="Save the hours" busyLabel="Saving" doneLabel="Saved">
        <WeekHours
          label="opening times of the bicycle workshop"
          name="hours"
          value={hours}
          onValueChange={setHours}
          step={5}
          required
        />
      </Form>
      <div>
        <WeekHours label="on the website" value={hours} readOnly timeZone="Asia/Kolkata" />
        <p suppressHydrationWarning>{writeHours(hours, { locale: 'en-GB' })}</p>
      </div>
    </div>
  )
}

export default {
  title: 'WeekHours',
  order: 51.6,
  note: 'Opening times of a week, to fill in or to read. isOpenAt and writeHours read the same value.',
  code: '<WeekHours label="opening times" value={hours} onValueChange={setHours} />',
  Demo: WeekHoursDemo,
} satisfies Demo
