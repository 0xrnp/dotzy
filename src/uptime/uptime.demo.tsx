import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { RadioGroup } from '../radio-group'
import { Uptime, type UptimeDay, type UptimeService } from '.'

const END = Date.UTC(2026, 11, 20)
const dateOf = (ago: number) => new Date(END - ago * 86_400_000).toISOString().slice(0, 10)

/** The last year without trouble, except on the days that are given by how long ago they were. */
const days = (trouble: Record<number, Omit<UptimeDay, 'date'>>, since = 365): UptimeDay[] =>
  Array.from({ length: since }, (_, i) => since - 1 - i).map((ago) => ({
    date: dateOf(ago),
    share: 1,
    ...trouble[ago],
  }))

const good: UptimeService[] = [
  {
    id: 'site',
    name: 'Website',
    signal: 'live',
    days: days({ 71: { share: 0.9996, note: 'Images missing for half a minute' } }),
  },
  {
    id: 'api',
    name: 'API',
    signal: 'live',
    days: days({
      12: { share: 0.972, note: 'API slow for 40 minutes' },
      13: { share: 0.81, note: 'Database moved to new machines, which took longer than planned' },
      58: { share: 0.991 },
      140: { share: 0.4, note: 'Power cut' },
    }),
  },
  {
    id: 'mail',
    name: 'Mail and messages to phones',
    signal: 'live',
    days: days({ 30: { share: null }, 31: { share: null }, 44: { share: 0.984 } }),
  },
  { id: 'search', name: 'Search, new this autumn', signal: 'live', days: days({}, 24) },
]
const troubled = good.map(
  (service): UptimeService =>
    service.id === 'mail'
      ? {
          ...service,
          signal: 'strained',
          text: 'mail is late',
          days: [
            ...service.days,
            { date: dateOf(0), signal: 'strained', note: 'Mail is late by 10 minutes' },
          ],
        }
      : service,
)

const views = ['now', 'trouble', 'a year', 'loading', 'empty'] as const

function StatusPage() {
  const [view, setView] = useState<(typeof views)[number]>('now')
  const none = view === 'loading' || view === 'empty'
  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <RadioGroup
        label="show"
        direction="row"
        options={views.map((value) => ({ value, label: value }))}
        value={view}
        onValueChange={setView}
      />
      <Uptime
        label="our services"
        services={none ? [] : view === 'trouble' ? troubled : good}
        period={view === 'a year' ? 365 : 90}
        color="good"
        loading={view === 'loading'}
        emptyText="no services yet"
        style={{ marginTop: 24 }}
      />
    </div>
  )
}

export default {
  title: 'Uptime',
  order: 41.4,
  wide: true,
  note: 'A status page: what each service is now, how each day was, and the share of time it worked. Bad days are heavier as well as in another colour. Point at a day, or use the arrow keys.',
  code: `<Uptime label="our services" services={[
  { id: 'api', name: 'API', signal: 'live', days: [
    { date: '2026-12-19', share: 0.972, note: 'API slow for 40 minutes' },
    { date: '2026-12-20', share: 1 },
  ] },
]} />`,
  Demo: StatusPage,
} satisfies Demo
