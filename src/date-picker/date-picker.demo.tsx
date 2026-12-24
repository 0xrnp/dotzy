import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { DatePicker } from '.'

const today = new Date()
const day = (offset: number) =>
  new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset)
const weekend = (date: Date) => date.getDay() === 0 || date.getDay() === 6

function DatePickerDemo() {
  const [visit, setVisit] = useState<Date | null>(null)
  return (
    <>
      <DatePicker
        label="Site visit, weekdays in the next 30 days"
        value={visit}
        onValueChange={setVisit}
        min={day(0)}
        max={day(30)}
        disabledDates={weekend}
        clearable
      />
      <DatePicker
        label="Début"
        locale="fr-FR"
        defaultValue={day(0)}
        clearLabel="Effacer"
        clearable
      />
      <DatePicker label="Not available" disabled />
      <DatePicker label="Renewal" description="We write to you a week before." clearable />
      <DatePicker
        label="Handover"
        defaultValue={day(-3)}
        error="This day has passed. Choose a later one."
      />
    </>
  )
}

export default {
  title: 'DatePicker',
  order: 51,
  note: 'Calendar days in your own time zone, written the way your locale writes them.',
  code: '<DatePicker label="Start" min={today} onValueChange={setStart} clearable />',
  Demo: DatePickerDemo,
} satisfies Demo
