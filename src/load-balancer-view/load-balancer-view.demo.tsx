import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import {
  type BalancedServer,
  type BalanceInput,
  type BalanceRule,
  balancerFrames,
  LoadBalancerView,
} from '.'

const trio: BalancedServer[] = [
  { id: 'a', label: 'app 1' },
  { id: 'b', label: 'app 2', signal: 'strained' },
  { id: 'c', label: 'app 3' },
]
/** Twelve requests, one each fifth of a second. The second server needs eight times as long. */
export const slowServer: Omit<BalanceInput, 'rule'> = {
  servers: trio,
  requests: Array.from({ length: 12 }, (_, i) => ({ at: i / 5, takes: 0.5 })),
  slow: { b: 8 },
}
const told = (nth: number) => {
  if (nth === 0)
    return 'The same requests come to both. Every request takes half a second, but `app 2` is slow and needs four seconds.'
  if (nth <= 3) return 'At first both do the same: one request for each server.'
  if (nth <= 12)
    return 'Round robin does not look at the servers, so requests pile up at `app 2`. The other rule sees that it still has one open, and gives it the next one only when all have as many.'
  return 'All are finished. With round robin a third of the visitors had to wait for the slow server.'
}
export const roundRobin = balancerFrames({ ...slowServer, rule: 'round-robin' }).map(
  (frame, nth) => ({ ...frame, caption: told(nth) }),
)
export const leastOpen = balancerFrames({ ...slowServer, rule: 'least-connections' })

const six: BalancedServer[] = [
  { id: 'oslo', weight: 2 },
  { id: 'lima', weight: 1 },
  { id: 'cairo', weight: 1 },
  { id: 'quito', weight: 3 },
  { id: 'hanoi', weight: 1 },
  { id: 'accra', weight: 0 },
]
const shops = ['web', 'phone', 'partner']
const outage: Omit<BalanceInput, 'rule'> = {
  servers: six,
  requests: Array.from({ length: 18 }, (_, i) => ({
    at: i / 4,
    takes: 1.2,
    from: shops[((i * 5) % 7) % 3],
  })),
  changes: [
    { at: 1.6, server: 'quito', signal: 'failed' },
    { at: 3.1, server: 'quito', signal: 'idle' },
  ],
  seed: 4,
}
const RULES: { value: BalanceRule; label: string }[] = [
  { value: 'weighted', label: 'weight' },
  { value: 'random', label: 'random' },
  { value: 'hash', label: 'key' },
]

function LoadBalancerViewDemo() {
  const [rule, setRule] = useState<BalanceRule>('weighted')
  const frames = balancerFrames({ ...outage, rule })
  return (
    <div style={{ display: 'grid', gap: 64, width: '100%' }}>
      <Player frames={roundRobin} label="One slow server">
        <div
          style={{
            display: 'grid',
            gap: 40,
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
          }}
        >
          <LoadBalancerView
            label="Round robin"
            servers={trio}
            rule="round-robin"
            frames={roundRobin}
          />
          <LoadBalancerView
            label="Fewest open requests"
            servers={trio}
            rule="least-connections"
            frames={leastOpen}
          />
        </div>
      </Player>
      <div style={{ display: 'grid', gap: 24, maxWidth: 720 }}>
        <SegmentedControl
          label="rule"
          options={RULES}
          value={rule}
          onValueChange={(value) => setRule(value as BalanceRule)}
        />
        <Player key={rule} frames={frames} label="A server fails and comes back">
          <LoadBalancerView
            label="Six servers, one of which fails"
            servers={six}
            rule={rule}
            frames={frames}
          />
        </Player>
      </div>
    </div>
  )
}

export default {
  title: 'LoadBalancerView',
  order: 116.55,
  wide: true,
  note: 'Who gets the next request, and what a slow or a dead server does to the rest.',
  code: `const input = {
  servers: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
  rule: 'least-connections',
  requests: [
    { at: 0, takes: 2 },
    { at: 0.5, takes: 1 },
    { at: 1, takes: 1 },
  ],
}

<LoadBalancerView
  label="Load balancer"
  servers={input.servers}
  rule={input.rule}
  frames={balancerFrames(input)}
/>`,
  Demo: LoadBalancerViewDemo,
} satisfies Demo
