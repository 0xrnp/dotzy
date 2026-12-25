import type { Demo } from '../../site/demo'
import { type CalendarEvent, EventCalendar } from '.'

const at = (day: number, hour = 0, minute = 0) => new Date(2026, 9, day, hour, minute)

const events: CalendarEvent[] = [
  { id: 'fair', title: 'Apple fair', start: at(8), end: at(12), allDay: true, color: 'good' },
  { id: 'walls', title: 'Painters in the hall', start: at(12), end: at(16), allDay: true },
  { id: 'moon', title: 'Full moon', start: at(26), allDay: true, color: 'series4' },
  {
    id: 'row',
    title: 'Rowing',
    start: at(13, 7),
    end: at(13, 8, 30),
    description: 'Meet at the red boathouse. Bring dry socks.',
  },
  {
    id: 'choir',
    title: 'Choir, lower voices',
    start: at(14, 18),
    end: at(14, 20),
    color: 'series2',
  },
  {
    id: 'choir-high',
    title: 'Choir, higher voices',
    start: at(14, 19),
    end: at(14, 21),
    color: 'series2',
  },
  { id: 'soup', title: 'Soup for the choir', start: at(14, 19, 30), end: at(14, 20, 30) },
  { id: 'keys', title: 'Give Marit the keys', start: at(14, 9) },
  {
    id: 'bees',
    title: 'Look after the bees',
    start: at(14, 11),
    end: at(14, 12, 15),
    color: 'good',
  },
  { id: 'dentist', title: 'Dentist', start: at(15, 10, 30), end: at(15, 11, 15) },
  {
    id: 'stars',
    title: 'Night of falling stars',
    start: at(16, 21),
    end: at(17, 2),
    color: 'series4',
    description: 'On the roof, if the clouds let us. The ladder is behind the piano.',
  },
  { id: 'market', title: 'Market', start: at(17, 9), end: at(17, 13) },
  {
    id: 'trip',
    title: 'Night train to the lakes',
    start: at(22, 20),
    end: at(27, 9),
    color: 'series2',
  },
]

function EventCalendarDemo() {
  return <EventCalendar label="village" events={events} defaultDate={at(14)} now={at(14, 14, 20)} />
}

export default {
  title: 'EventCalendar',
  order: 36.3,
  wide: true,
  note: 'A month or a week of events, also those at the same time or over several days. Press one to read more. Where there is no room for seven days, it becomes a list.',
  code: '<EventCalendar label="village" events={events} />',
  Demo: EventCalendarDemo,
} satisfies Demo
