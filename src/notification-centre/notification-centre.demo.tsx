import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Toasts, useToast } from '../toast'
import { type CentreNotification, NotificationCentre } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const HOUR = 3_600_000
/** Made when the bell is first pressed or something arrives, so they are always from today. */
const ago = (hours: number) => new Date(Date.now() - hours * HOUR)

const recent = (): CentreNotification[] => [
  {
    id: 'night-build',
    kind: 'builds',
    title: 'The night build broke',
    description: 'Two tests of the tide table did not agree with the moon.',
    date: ago(1),
    signal: 'failed',
    actions: [{ label: 'run it again', onPress: () => wait(1200) }],
  },
  {
    id: 'ines',
    kind: 'people',
    title: 'Ines Halloran wrote about the harbour map',
    description: 'Could the ferries be a little larger? I look at this on the boat.',
    date: ago(3),
  },
  {
    id: 'disk',
    kind: 'builds',
    title: 'The disk in the lighthouse is nearly full',
    date: ago(25),
    signal: 'strained',
  },
  { id: 'tomas', kind: 'people', title: 'Tomas Reyk joined the crew', date: ago(27), read: true },
  { id: 'release', kind: 'builds', title: 'Version 2.4 is out', date: ago(74), read: true },
]
const older = (): CentreNotification[] => [
  {
    id: 'port',
    kind: 'people',
    title: 'Port office changed its hours',
    date: ago(300),
    read: true,
  },
  { id: 'first', kind: 'builds', title: 'The first build that passed', date: ago(420), read: true },
]

function Desk() {
  const toast = useToast()
  const [items, setItems] = useState<CentreNotification[] | null>(null)
  const [more, setMore] = useState(true)
  const [open, setOpen] = useState(false)
  const [said, setSaid] = useState('')
  const count = useRef(0)

  const read = (ids: string[], now: boolean) =>
    setItems((all) =>
      (all ?? []).map((one) => (ids.includes(one.id) ? { ...one, read: now } : one)),
    )
  const arrive = () => {
    count.current += 1
    const id = `ferry ${count.current}`
    const title = `Ferry ${count.current} is in the harbour`
    setItems((all) => [{ id, kind: 'people', title, date: new Date() }, ...(all ?? recent())])
    // It is shown for a moment, and stays behind the bell.
    if (!open) toast({ title, action: { label: 'show all', onPress: () => setOpen(true) } })
  }

  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 20, alignItems: 'center' }}>
      <NotificationCentre
        items={items ?? []}
        loading={items === null && open}
        open={open}
        onOpenChange={(next) => {
          setOpen(next)
          if (next && !items) void wait(900).then(() => setItems((all) => all ?? recent()))
        }}
        onReadChange={read}
        onItemPress={(item) => setSaid(`opened ${item.id}`)}
        filters={[
          { value: 'builds', label: 'Builds' },
          { value: 'people', label: 'People' },
        ]}
        hasMore={more}
        onLoadMore={async () => {
          await wait(900)
          setItems((all) => [...(all ?? []), ...older()])
          setMore(false)
        }}
        announce={false}
        align="start"
      />
      <NotificationCentre
        items={[]}
        labels={{ bell: () => 'Notifications of an empty desk' }}
        align="start"
      />
      <NotificationCentre
        items={[]}
        labels={{ bell: () => 'Notifications without a connection' }}
        error="The post office does not answer."
        onRetry={() => setSaid('asked again')}
        align="start"
      />
      <Button variant="quiet" onClick={arrive}>
        let something happen
      </Button>
      <span role="status">{said}</span>
    </div>
  )
}

const NotificationCentreDemo = () => (
  <Toasts>
    <Desk />
  </Toasts>
)

export default {
  title: 'NotificationCentre',
  order: 30.5,
  note: 'A bell, and behind it what has happened, day by day. A toast says it once and leads here.',
  code: '<NotificationCentre items={items} onReadChange={save} />',
  Demo: NotificationCentreDemo,
} satisfies Demo
