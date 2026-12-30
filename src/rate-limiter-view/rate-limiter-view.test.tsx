import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { Player } from '../player'
import { type RateLimit, RateLimiterView } from '.'
import { buckets, burst, requests, story } from './rate-limiter-view.demo'

const fixed: RateLimit = { kind: 'fixed-window', limit: 4, window: 1 }
const sliding: RateLimit = { kind: 'sliding-window', limit: 4, window: 1 }
const lines = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const verdict = () => screen.getByRole('status').textContent

const watchers = new Set<(entries: { isIntersecting: boolean }[]) => void>()
const see = (isIntersecting: boolean) =>
  act(() => {
    for (const tell of watchers) tell([{ isIntersecting }])
  })
beforeEach(() => {
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        watchers.add(tell)
      }
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  watchers.clear()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('a story', () => {
  it('shows the burst at the edge of a window, and what a sliding one does about it', () => {
    const view = (rule: RateLimit, step: number) => (
      <RateLimiterView label="Limiter" rule={rule} requests={requests} frames={story} step={step} />
    )
    const { rerender } = render(view(fixed, 0))
    expect(screen.getByText('No request has come yet.')).toBeTruthy()
    rerender(view(fixed, 2))
    expect(screen.getByText('4 requests pass. No room for more.')).toBeTruthy()
    expect(screen.getByText('8 within 1s')).toBeTruthy()
    const show = vi.spyOn(Wire.prototype, 'show')
    rerender(view(sliding, 2))
    expect(screen.getByText('4 refused: too many requests. Try again in 0.55s.')).toBeTruthy()
    expect(screen.getByText('4 within 1s')).toBeTruthy()
    expect(show.mock.calls.map(([signal]) => signal)).toContain('failed')
    expect(lines()[0]).toBe('sliding window, 4 in 1s: 4 of 4 used')
    expect(lines()).toHaveLength(9)
    expect(lines().at(-1)).toBe('1.2s: refused, too many requests')
    rerender(view(sliding, 4))
    expect(screen.getByText('1 request passes. Room for 1 more.')).toBeTruthy()
  })

  it('says what waits in a leaky bucket and when it goes on', () => {
    const view = (step: number) => (
      <RateLimiterView
        label="Leaky"
        rule={{ kind: 'leaky-bucket', size: 4, leak: 2 }}
        requests={burst}
        frames={buckets}
        step={step}
      />
    )
    const { rerender } = render(view(0))
    expect(screen.getByText(/^4 requests wait in the bucket, the last one for 2s\./)).toBeTruthy()
    expect(screen.getByText('1 refused: too many requests. Try again in 0.5s.')).toBeTruthy()
    expect(lines()[4]).toBe('0s: passed, reaches the service at 2s')
    rerender(view(3))
    expect(screen.getByText('No new request.')).toBeTruthy()
    expect(lines()[0]).toContain('0 of 4 wait')
  })

  it('leaves the caption to a player, and takes a description of its own', () => {
    render(
      <Player frames={story}>
        <RateLimiterView
          label="Limiter"
          rule={fixed}
          requests={requests}
          frames={story}
          describe={({ now }) => `Now it is ${now}`}
        />
      </Player>,
    )
    expect(lines()).toEqual(['Now it is 0'])
    expect(document.querySelector('figcaption')).toBeNull()
  })

  it('shows all requests at once without frames, also very many or none', () => {
    const { rerender } = render(
      <RateLimiterView
        label="All"
        rule={fixed}
        requests={Array.from({ length: 9000 }, (_, i) => i / 3000)}
      />,
    )
    expect(screen.getByText('12')).toBeTruthy()
    expect(screen.getByText(/not drawn/)).toBeTruthy()
    expect(lines()).toHaveLength(41)
    rerender(<RateLimiterView label="All" rule={fixed} requests={[]} frames={[]} />)
    expect(screen.getByText('No request has come yet.')).toBeTruthy()
  })

  it('warns about a rule, a time and a frame that are wrong', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      <RateLimiterView
        label="Odd"
        rule={{ kind: 'token-bucket', size: -1, refill: 1 }}
        requests={[Number.NaN, 1]}
        frames={[{ caption: '', now: Number.NaN }]}
      />,
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'RateLimiterView: `size` is -1, but needs a whole number from 0.',
      'RateLimiterView: 1 of `requests` are no numbers, so they are left out.',
      'RateLimiterView: frame 0: `now` is NaN, but needs seconds.',
    ])
  })
})

describe('a limiter to try', () => {
  const rule: RateLimit = { kind: 'token-bucket', size: 2, refill: 1 }
  const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  it('answers each press, and lets one pass again after some time', () => {
    vi.useFakeTimers()
    const onRequest = vi.fn()
    render(<RateLimiterView label="Try" rule={rule} onRequest={onRequest} />)
    expect(verdict()).toBe('No request has come yet.')
    press('Send 5 at once')
    expect(verdict()).toBe(
      '2 requests pass. No room for more. 3 refused: too many requests. Try again in 1s.',
    )
    expect(onRequest).toHaveBeenCalledTimes(5)
    expect(onRequest).toHaveBeenLastCalledWith({
      request: 4,
      at: 0,
      passed: false,
      left: 0,
      again: 1,
    })
    pass(900)
    // The answer is read out once, not again with every tick.
    expect(verdict()).toContain('Try again in 1s.')
    press('Send a request')
    expect(verdict()).toBe('1 refused: too many requests. Try again in 0.1s.')
    pass(160)
    press('Send a request')
    expect(verdict()).toBe('1 request passes. No room for more.')
    press('Start over')
    expect(verdict()).toBe('No request has come yet.')
    expect(vi.getTimerCount()).toBe(0)
  })

  it('has a clock that starts with a press and rests when nothing changes or nobody looks', () => {
    vi.useFakeTimers()
    const { unmount } = render(<RateLimiterView label="Try" rule={rule} />)
    expect(vi.getTimerCount()).toBe(0)
    press('Send a request')
    expect(vi.getTimerCount()).toBe(1)
    pass(400)
    see(false)
    expect(vi.getTimerCount()).toBe(0)
    pass(60_000)
    expect(lines()[0]).toContain('1 of 2 tokens')
    see(true)
    pass(1000)
    expect(lines()[0]).toContain('2 of 2 tokens')
    expect(vi.getTimerCount()).toBe(0)
    press('Send a request')
    expect(lines()).toHaveLength(3)
    expect(lines().at(-1)).toBe('1s: passed')
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('never starts a clock for a bucket that does not fill up', () => {
    vi.useFakeTimers()
    render(<RateLimiterView label="Try" rule={{ ...rule, refill: 0 }} />)
    press('Send a request')
    pass(700)
    expect(vi.getTimerCount()).toBe(0)
  })
})
