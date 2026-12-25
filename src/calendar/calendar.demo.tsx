import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Calendar, type DayMark, type DayRange } from '.'

const day = (date: number, month = 4) => new Date(2027, month, date)
const marks: DayMark[] = [
  { date: day(4), label: 'choir practice', color: 'series3' },
  { date: day(11), label: 'choir practice', color: 'series3' },
  { date: day(18), label: 'choir practice', color: 'series3' },
  { date: day(18), label: 'rent is due', color: 'series5' },
  { date: day(25), label: 'choir practice', color: 'series3' },
]
const booked = [day(8), day(9), day(22, 5), day(23, 5)]

function CalendarDemo() {
  const [chosen, setChosen] = useState<Date | null>(day(11))
  const [stay, setStay] = useState<DayRange>([day(27), day(3, 5)])
  const nights = Math.round((stay[1].getTime() - stay[0].getTime()) / 86_400_000)
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 24, width: '100%' }}>
      <Calendar label="spring term" value={chosen} onValueChange={setChosen} marks={marks} />
      <Calendar
        range
        label="your stay in the cabin"
        value={stay}
        onValueChange={setStay}
        months={2}
        min={day(3)}
        disabledDates={booked}
        description={nights === 1 ? '1 night.' : `${nights} nights.`}
      />
    </div>
  )
}

export default {
  title: 'Calendar',
  order: 51.1,
  wide: true,
  note: 'One day, or two with a wire between them. Dots say that there is something on a day.',
  code: '<Calendar label="your stay" range value={stay} onValueChange={setStay} months={2} />',
  Demo: CalendarDemo,
} satisfies Demo
