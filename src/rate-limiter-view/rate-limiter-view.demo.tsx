import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Player } from '../player'
import { SegmentedControl } from '../toggle'
import { limiterFrames, type RateLimit, type RateLimiterFrame, RateLimiterView } from '.'

export const requests = [0.75, 0.8, 0.85, 0.9, 1.05, 1.1, 1.15, 1.2, 1.5, 1.8]
export const story: RateLimiterFrame[] = [
  {
    now: 0,
    caption: 'The service can bear 4 requests in a second. Two limiters say so, each in its way.',
  },
  { now: 0.9, caption: 'Four requests come late in the first second. Both let them pass.' },
  {
    now: 1.2,
    caption:
      'Four more come. For the fixed window a new second has begun, so it starts from nothing: 8 requests in half a second. The sliding window looks back one whole second and refuses them.',
  },
  { now: 1.5, caption: 'Now the fixed window is used up too.' },
  {
    now: 1.8,
    caption:
      'For the sliding window the first ones are more than a second old. There is room again.',
  },
]

const tokens: RateLimit = { kind: 'token-bucket', size: 4, refill: 2 }
const leaky: RateLimit = { kind: 'leaky-bucket', size: 4, leak: 2 }
export const burst = [0, 0, 0, 0, 0, 0.5, 1.2]
export const buckets = limiterFrames(leaky, burst, (now, here) => {
  if (now === 0)
    return 'Five requests at once. Both buckets hold 4, so one is refused. The token bucket lets the others through at once, the leaky one makes them wait.'
  if (here.length > 0)
    return `At ${now} s one more comes, and there is room for it in both. The leaky bucket sends one on every half second.`
  return 'The last one has left the leaky bucket. The token bucket sent every request on as soon as it came, and has filled up again.'
})

const RULES: Record<string, RateLimit> = {
  tokens,
  leaky,
  fixed: { kind: 'fixed-window', limit: 4, window: 2 },
  sliding: { kind: 'sliding-window', limit: 4, window: 2 },
}
const PAIR = {
  display: 'grid',
  gap: 40,
  gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 420px), 1fr))',
}

function RateLimiterViewDemo() {
  const [rule, setRule] = useState('tokens')
  return (
    <div style={{ display: 'grid', gap: 64, width: '100%' }}>
      <Player frames={story} label="The burst at the edge of a window">
        <div style={PAIR}>
          <RateLimiterView
            label="Fixed window"
            rule={{ kind: 'fixed-window', limit: 4, window: 1 }}
            requests={requests}
            frames={story}
          />
          <RateLimiterView
            label="Sliding window"
            rule={{ kind: 'sliding-window', limit: 4, window: 1 }}
            requests={requests}
            frames={story}
          />
        </div>
      </Player>
      <Player frames={buckets} label="Two buckets">
        <div style={PAIR}>
          <RateLimiterView
            label="Token bucket"
            rule={tokens}
            requests={burst}
            frames={buckets}
            span={4}
          />
          <RateLimiterView
            label="Leaky bucket"
            rule={leaky}
            requests={burst}
            frames={buckets}
            span={4}
          />
        </div>
      </Player>
      <div style={{ display: 'grid', gap: 24, maxWidth: 620 }}>
        <SegmentedControl
          label="rule"
          options={Object.keys(RULES).map((value) => ({ value, label: value }))}
          value={rule}
          onValueChange={setRule}
        />
        <RateLimiterView label="A rate limiter to try" rule={RULES[rule] ?? tokens} span={8} />
      </div>
    </div>
  )
}

export default {
  title: 'RateLimiterView',
  order: 116.45,
  wide: true,
  note: 'Why some requests pass and others hear "too many requests": two buckets and two windows. Send a few and see.',
  code: `<RateLimiterView
  label="Rate limiter"
  rule={{ kind: 'token-bucket', size: 4, refill: 2 }}
/>`,
  Demo: RateLimiterViewDemo,
} satisfies Demo
