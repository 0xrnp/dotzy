import type { Demo } from '../../site/demo'
import { Activity, type ActivityDay } from '.'

const END = Date.UTC(2026, 11, 20)

/** Random-looking, but the same on every visit: busy weekdays, and a holiday in August. */
const notes: ActivityDay[] = Array.from({ length: 365 }, (_, i) => {
  const day = new Date(END - i * 86_400_000)
  const noise = Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1
  const quiet = day.getUTCDay() % 6 === 0 ? 0.75 : 0.4
  const away = day.getUTCMonth() === 7 && day.getUTCDate() < 20
  const count = away || noise < quiet ? 0 : Math.ceil((noise - quiet) * 11)
  return { date: day.toISOString().slice(0, 10), count: i === 47 ? 31 : count }
})
const noted = (count: number) => (count === 1 ? '1 note' : `${count} notes`)

export default {
  title: 'Activity',
  order: 134,
  wide: true,
  note: 'A year of days. More is larger as well as brighter. Point at a day, or use the arrow keys.',
  code: '<Activity label="Notes" data={[{ date: "2026-11-02", count: 3 }]} end="2026-12-20" />',
  Demo: () => (
    <div style={{ display: 'grid', gap: 48, width: '100%' }}>
      <Activity label="Notes I wrote down" data={notes} end="2026-12-20" countText={noted} />
      <Activity
        label="In German, with nothing in it yet"
        data={[]}
        end="2026-12-20"
        locale="de-DE"
        totalText={() => 'Im letzten Jahr nichts.'}
        labels={{ less: 'weniger', more: 'mehr' }}
      />
    </div>
  ),
} satisfies Demo
