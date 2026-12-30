import type { Frame } from '../player/frame'

/** Who may pass, and when. Times are in seconds. */
export type RateLimit =
  /** Each request takes a token. `refill` new ones come each second, until `size` are there. */
  | { kind: 'token-bucket'; size: number; refill: number }
  /** Requests wait in a bucket for `size` of them, and `leak` leave it each second, evenly. */
  | { kind: 'leaky-bucket'; size: number; leak: number }
  /** `limit` requests in each window. The next window starts from nothing. */
  | { kind: 'fixed-window'; limit: number; window: number }
  /** `limit` requests in the last `window` seconds, wherever one looks from. */
  | { kind: 'sliding-window'; limit: number; window: number }

export interface LimitedRequest {
  /** Its place in the list of times that you gave. */
  request: number
  /** When it came. */
  at: number
  passed: boolean
  /** How many more would pass at the same moment. */
  left: number
  /** When it reaches the service. Later than `at` only when it waits in a leaky bucket. */
  through?: number | undefined
  /** For a refused one: when the next one can pass. Undefined when that never happens. */
  again?: number | undefined
}

/** One step, as plain JSON. For example `{ "caption": "Four more come.", "now": 1.2 }`. */
export interface RateLimiterFrame extends Frame {
  /** The time in seconds. Every request up to it has come. */
  now: number
}

/** Millionths of a second. Without it, 0.3 - 0.1 would be a little less than 0.2. */
const tidy = (n: number) => Math.round(n * 1e6) / 1e6
const finite = (n: number) => (Number.isFinite(n) ? tidy(n) : undefined)

interface Limiter {
  ask: (at: number) => Omit<LimitedRequest, 'request' | 'at'>
  /** Tokens, waiting requests or used places. Not for a time before the last request. */
  inside: (at: number) => number
  /** From when on nothing changes without a new request. */
  rest: () => number
}

/** Both buckets let the same requests in. They differ in when a request reaches the service. */
function bucket(size: number, rate: number, waits: boolean): Limiter {
  // Counted from when the bucket was last at rest, so no fractions are added up.
  let since = 0
  let taken = 0
  const back = (at: number) => Math.min(taken, tidy((at - since) * rate))
  return {
    ask: (at) => {
      if (back(at) >= taken) {
        since = at
        taken = 0
      }
      const whole = Math.floor(back(at))
      const passed = taken - whole < size
      if (passed) taken++
      return {
        passed,
        left: size - taken + whole,
        ...(passed
          ? { through: waits ? finite(since + taken / rate) : at }
          : { again: size > 0 ? finite(since + (taken - size + 1) / rate) : undefined }),
      }
    },
    inside: (at) => (waits ? taken - Math.floor(back(at)) : size - taken + back(at)),
    rest: () => (rate > 0 ? tidy(since + taken / rate) : since),
  }
}

function fixedWindow(limit: number, window: number): Limiter {
  const windowOf = (at: number) => Math.floor(tidy(at / window))
  let current = Number.NEGATIVE_INFINITY
  let used = 0
  return {
    ask: (at) => {
      if (windowOf(at) !== current) {
        current = windowOf(at)
        used = 0
      }
      const passed = used < limit
      if (passed) used++
      return {
        passed,
        left: limit - used,
        ...(passed
          ? { through: at }
          : { again: limit > 0 ? tidy((current + 1) * window) : undefined }),
      }
    },
    inside: (at) => (windowOf(at) === current ? used : 0),
    rest: () => (used > 0 ? tidy((current + 1) * window) : Number.NEGATIVE_INFINITY),
  }
}

function slidingWindow(limit: number, window: number): Limiter {
  const passes: number[] = []
  let first = 0
  const isOld = (pass: number, at: number) => tidy(at - pass) >= window
  return {
    ask: (at) => {
      while (first < passes.length && isOld(passes[first] ?? 0, at)) first++
      const passed = passes.length - first < limit
      if (passed) passes.push(at)
      const oldest = passes[first]
      return {
        passed,
        left: limit - passes.length + first,
        ...(passed
          ? { through: at }
          : { again: oldest === undefined ? undefined : tidy(oldest + window) }),
      }
    },
    inside: (at) => passes.slice(first).filter((pass) => !isOld(pass, at)).length,
    rest: () => tidy((passes.at(-1) ?? Number.NEGATIVE_INFINITY) + window),
  }
}

function limiterOf(rule: RateLimit): Limiter {
  switch (rule.kind) {
    case 'token-bucket':
      return bucket(rule.size, rule.refill, false)
    case 'leaky-bucket':
      return bucket(rule.size, rule.leak, true)
    case 'fixed-window':
      return fixedWindow(rule.limit, rule.window)
    case 'sliding-window':
      return slidingWindow(rule.limit, rule.window)
  }
}

/** The rule with numbers that can be used, and what a page should hear about the others. */
export function readLimit(asked: RateLimit): { rule: RateLimit; problems: string[] } {
  const problems: string[] = []
  const given = asked as unknown as Readonly<Record<string, unknown>>
  const read = (name: string, fallback: number, fits: (n: number) => boolean, needs: string) => {
    const value = given[name]
    if (typeof value === 'number' && Number.isFinite(value) && fits(value)) return value
    problems.push(`\`${name}\` is ${value}, but needs ${needs}`)
    return fallback
  }
  const count = (name: string) =>
    read(name, 1, (n) => n >= 0 && Number.isInteger(n), 'a whole number from 0')
  const rate = (name: string) => read(name, 1, (n) => n >= 0, 'a number from 0')
  const window = () => read('window', 1, (n) => n > 0, 'seconds above 0')
  switch (asked.kind) {
    case 'leaky-bucket':
      return { rule: { kind: asked.kind, size: count('size'), leak: rate('leak') }, problems }
    case 'fixed-window':
    case 'sliding-window':
      return { rule: { kind: asked.kind, limit: count('limit'), window: window() }, problems }
    default:
      if (asked.kind !== 'token-bucket') problems.push(`kind "${given.kind}" does not exist`)
      return {
        rule: { kind: 'token-bucket', size: count('size'), refill: rate('refill') },
        problems,
      }
  }
}

/** All requests up to a moment, and how the limiter stands then. */
export function runLimit(
  rule: RateLimit,
  times: readonly number[],
  until = Number.POSITIVE_INFINITY,
) {
  const limiter = limiterOf(readLimit(rule).rule)
  const decisions = times
    .map((at, request) => ({ at, request }))
    .filter(({ at }) => Number.isFinite(at) && at <= until)
    .toSorted((a, b) => a.at - b.at)
    .map(({ at, request }): LimitedRequest => ({ request, at, ...limiter.ask(at) }))
  return { decisions, inside: limiter.inside, rest: limiter.rest() }
}

/**
 * Says for each request if it passes, when it reaches the service, and how many more would have
 * passed. The answer is in the order of time, also when the times are not. What is no number is
 * left out.
 */
export const limitRequests = (rule: RateLimit, times: readonly number[]): LimitedRequest[] =>
  runLimit(rule, times).decisions

export interface Burst {
  count: number
  from: number
  to: number
}

/** The most requests that reached the service in less than `window` seconds. Times are in order. */
export function busiest(times: readonly number[], window: number): Burst | undefined {
  let best: Burst | undefined
  let first = 0
  times.forEach((to, i) => {
    while (tidy(to - (times[first] ?? to)) >= window) first++
    const count = i - first + 1
    if (count > (best?.count ?? 0)) best = { count, from: times[first] ?? to, to }
  })
  return best
}

const many = (count: number) => `${count} ${count === 1 ? 'request' : 'requests'}`

function tell(now: number, here: readonly LimitedRequest[], waits: boolean): string {
  if (here.length === 0)
    return now === 0 ? 'Nothing has come yet.' : `At ${now} s the bucket is empty again.`
  const passed = here.filter((one) => one.passed).length
  const refused = here.length - passed
  const word = waits ? (passed === 1 ? 'waits' : 'wait') : passed === 1 ? 'passes' : 'pass'
  const parts = [
    ...(passed > 0 ? [`${passed} ${word}`] : []),
    ...(refused > 0 ? [`${refused} ${refused === 1 ? 'is' : 'are'} refused`] : []),
  ]
  return `At ${now} s: ${many(here.length)}. ${parts.join(', ')}.`
}

/**
 * Makes the frames: one for the start, and one for each time at which requests come. `say` writes
 * the captions. The same frames also run with another rule, to compare the two.
 */
export function limiterFrames(
  rule: RateLimit,
  times: readonly number[],
  say?: (now: number, requests: readonly LimitedRequest[]) => string,
): RateLimiterFrame[] {
  const decisions = limitRequests(rule, times)
  const byTime = new Map<number, LimitedRequest[]>()
  let gone = 0
  for (const one of decisions) {
    const same = byTime.get(one.at)
    if (same) same.push(one)
    else byTime.set(one.at, [one])
    gone = Math.max(gone, one.at, one.through ?? one.at)
  }
  const moments = [...new Set([Math.min(0, decisions[0]?.at ?? 0), ...byTime.keys(), gone])]
  const caption = say ?? ((now, here) => tell(now, here, rule.kind === 'leaky-bucket'))
  return moments.map((now) => ({ now, caption: caption(now, byTime.get(now) ?? []) }))
}
