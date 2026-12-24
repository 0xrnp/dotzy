import { useMemo } from 'react'
import type { Demo } from '../../site/demo'
import { useLive } from '../look/use-live'
import { Timeline, type TimelineItem } from '.'

const MINUTE = 60_000

const release = (now: number): TimelineItem[] => [
  { id: 'cut', title: 'Release cut', time: now - 95 * MINUTE },
  {
    id: 'test',
    title: 'Tests',
    time: now - 80 * MINUTE,
    signal: 'strained',
    content:
      'Two of 1,204 needed a second try: payment-timeout and a-test-with-a-very-long-name-indeed.',
  },
  { id: 'eu', title: 'Sent to Frankfurt', time: now - 45 * MINUTE },
  { id: 'in', title: 'Send to Mumbai', time: now + 25 * MINUTE },
  { id: 'all', title: 'Send everywhere', time: now + 24 * 60 * MINUTE },
]

const order: TimelineItem[] = [
  { id: 'back', title: 'Money returned', time: '2026-11-06' },
  {
    id: 'fail',
    title: 'Delivery',
    time: '2026-11-05',
    signal: 'failed',
    content: 'Nobody was at the door.',
  },
  { id: 'sent', title: 'Sent', time: '2026-11-03' },
  { id: 'paid', title: 'Paid', time: '2026-11-02' },
]

function TimelineDemo() {
  const live = useLive()
  // A server cannot know when the page is read.
  const now = useMemo(() => (live ? Date.now() : Date.UTC(2026, 10, 2, 9)), [live])
  return (
    <>
      <Timeline label="release 41" items={release(now)} />
      <Timeline label="order, newest first" items={order} />
    </>
  )
}

export default {
  title: 'Timeline',
  order: 94,
  note: 'Lit up to now. It goes on by itself when the next moment comes.',
  code: '<Timeline label="release" items={[{ id: "cut", title: "Release cut", time: date }]} />',
  Demo: TimelineDemo,
} satisfies Demo
