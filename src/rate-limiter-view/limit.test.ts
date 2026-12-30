import { describe, expect, it } from 'vitest'
import { busiest, limiterFrames, limitRequests, type RateLimit, readLimit, runLimit } from './limit'

const passes = (rule: RateLimit, times: number[]) =>
  limitRequests(rule, times).map(({ passed }) => (passed ? 1 : 0))
const tokens = (size: number, refill: number): RateLimit => ({ kind: 'token-bucket', size, refill })
const leaky = (size: number, leak: number): RateLimit => ({ kind: 'leaky-bucket', size, leak })
const fixed = (limit: number, window: number): RateLimit => ({
  kind: 'fixed-window',
  limit,
  window,
})
const sliding = (limit: number, window: number): RateLimit => ({
  kind: 'sliding-window',
  limit,
  window,
})

describe('limitRequests', () => {
  it('lets a burst pass until the tokens are gone, and says when the next one is there', () => {
    expect(limitRequests(tokens(2, 4), [1, 1, 1])).toEqual([
      { request: 0, at: 1, passed: true, left: 1, through: 1 },
      { request: 1, at: 1, passed: true, left: 0, through: 1 },
      { request: 2, at: 1, passed: false, left: 0, again: 1.25 },
    ])
  })

  it('has a token exactly when it is whole, also in fractions', () => {
    // As plain numbers (0.3 - 0.1) * 5 is less than 1.
    expect(passes(tokens(1, 5), [0.1, 0.3, 0.5, 0.7, 0.9])).toEqual([1, 1, 1, 1, 1])
    expect(passes(tokens(1, 5), [0.1, 0.299])).toEqual([1, 0])
    expect(passes(tokens(1, 1 / 3), [0, 2.99, 3, 6])).toEqual([1, 0, 1, 1])
  })

  it('does not add up errors over many requests', () => {
    const times = Array.from({ length: 50_000 }, (_, i) => i * 0.1)
    expect(passes(tokens(1, 10), times).every(Boolean)).toBe(true)
    expect(passes(leaky(1, 10), times).every(Boolean)).toBe(true)
    // Two at each tenth: one of them passes, every time, once the bucket is used up.
    const twice = times.flatMap((time) => [time, time])
    expect(passes(tokens(3, 10), twice).filter(Boolean)).toHaveLength(50_002)
  })

  it('never has more tokens than fit in', () => {
    expect(passes(tokens(2, 1), [0, 100, 100, 100])).toEqual([1, 1, 1, 0])
  })

  it('makes requests wait in a leaky bucket, and lets in the same ones as a token bucket', () => {
    const times = [0, 0, 0, 0, 0.3, 0.5, 0.5, 1.7, 9]
    const all = limitRequests(leaky(3, 2), times)
    expect(all.map(({ through }) => through)).toEqual([
      0.5,
      1,
      1.5,
      undefined,
      undefined,
      2,
      undefined,
      2.5,
      9.5,
    ])
    expect(passes(leaky(3, 2), times)).toEqual(passes(tokens(3, 2), times))
    expect(all.map(({ again }) => again)).toEqual(
      limitRequests(tokens(3, 2), times).map(({ again }) => again),
    )
  })

  it('starts a fixed window from nothing exactly at its edge', () => {
    expect(passes(fixed(2, 1), [0.9, 0.95, 0.999, 1, 1.05, 1.1])).toEqual([1, 1, 0, 1, 1, 0])
    // As plain numbers 0.3 / 0.1 is less than 3.
    expect(passes(fixed(1, 0.1), [0.2, 0.3, 0.6, 0.7])).toEqual([1, 1, 1, 1])
    expect(limitRequests(fixed(1, 0.1), [0.2, 0.25])[1]?.again).toBe(0.3)
  })

  it('looks back one whole window when it slides', () => {
    expect(passes(sliding(2, 1), [0.9, 0.95, 1.05, 1.899, 1.9, 1.95])).toEqual([1, 1, 0, 0, 1, 1])
    expect(passes(sliding(1, 0.2), [0.1, 0.3, 0.5, 0.69])).toEqual([1, 1, 1, 0])
    expect(limitRequests(sliding(1, 1), [0.5, 0.75])[1]).toMatchObject({
      passed: false,
      again: 1.5,
    })
  })

  it('shows the burst at the edge of a fixed window', () => {
    const times = [0.8, 0.85, 0.9, 1.05, 1.1, 1.15]
    const reached = (rule: RateLimit) =>
      limitRequests(rule, times).flatMap(({ through }) => through ?? [])
    expect(busiest(reached(fixed(3, 1)), 1)).toEqual({ count: 6, from: 0.8, to: 1.15 })
    expect(busiest(reached(sliding(3, 1)), 1)?.count).toBe(3)
    expect(busiest([], 1)).toBeUndefined()
    expect(busiest([0.1, 1.1], 1)?.count).toBe(1)
  })

  it('answers in the order of time, and leaves out what is no number', () => {
    const all = limitRequests(fixed(1, 1), [2.5, Number.NaN, 0.5, 2.1])
    expect(all.map(({ request, passed }) => [request, passed])).toEqual([
      [2, true],
      [3, true],
      [0, false],
    ])
  })

  it('lets nobody pass without room, and never fills up without a refill', () => {
    for (const rule of [tokens(0, 1), leaky(0, 1), fixed(0, 1), sliding(0, 1)])
      expect(limitRequests(rule, [0])).toEqual([{ request: 0, at: 0, passed: false, left: 0 }])
    expect(limitRequests(tokens(1, 0), [0, 1e6])[1]).toEqual({
      request: 1,
      at: 1e6,
      passed: false,
      left: 0,
    })
  })

  it('works with the times of a real clock', () => {
    const start = 1_790_000_000
    expect(passes(tokens(1, 5), [start + 0.1, start + 0.3, start + 0.45])).toEqual([1, 1, 0])
  })
})

it('knows when nothing changes any more', () => {
  expect(runLimit(tokens(4, 2), [0, 0, 1]).rest).toBe(1.5)
  expect(runLimit(leaky(4, 2), [0, 0]).rest).toBe(1)
  expect(runLimit(fixed(4, 2), [2.5]).rest).toBe(4)
  expect(runLimit(sliding(4, 2), [2.5]).rest).toBe(4.5)
  expect(runLimit(tokens(4, 0), [3]).rest).toBe(3)
})

it('says what is wrong with a rule, and goes on', () => {
  expect(readLimit({ kind: 'fixed-window', limit: 2.5, window: 0 })).toEqual({
    rule: { kind: 'fixed-window', limit: 1, window: 1 },
    problems: [
      '`limit` is 2.5, but needs a whole number from 0',
      '`window` is 0, but needs seconds above 0',
    ],
  })
  expect(readLimit({ kind: 'magic' } as unknown as RateLimit).problems[0]).toBe(
    'kind "magic" does not exist',
  )
})

it('makes a frame for each moment, and one when the bucket is empty', () => {
  expect(limiterFrames(fixed(2, 1), [0.5, 0.5, 0.5, 1])).toEqual([
    { now: 0, caption: 'Nothing has come yet.' },
    { now: 0.5, caption: 'At 0.5 s: 3 requests. 2 pass, 1 is refused.' },
    { now: 1, caption: 'At 1 s: 1 request. 1 passes.' },
  ])
  expect(limiterFrames(leaky(2, 1), [1]).at(-1)).toEqual({
    now: 2,
    caption: 'At 2 s the bucket is empty again.',
  })
  expect(limiterFrames(fixed(1, 1), [])).toHaveLength(1)
})
