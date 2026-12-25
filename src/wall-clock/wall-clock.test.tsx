import { act, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { WallClock, type WallClockFace, type WallClockShape } from '.'
import { caseOf, cuckoo } from './case'
import { dialOf } from './dial'

const SHAPES: WallClockShape[] = [
  'round',
  'square',
  'octagon',
  'oval',
  'arch',
  'flower',
  'sunburst',
  'cuckoo',
  'watch',
]
const FACES: WallClockFace[] = ['numbers', 'quarters', 'roman', 'marks', 'dots']

const spots = (path: string) =>
  [...path.matchAll(/M(-?[\d.]+) (-?[\d.]+)h0/g)].map(([, x, y]) => [Number(x), Number(y)] as const)
const turns = () =>
  [...document.querySelectorAll<SVGGElement>('.dz-wall-clock-hand')].map((hand) =>
    Number(/rotate\((.+)deg\)/.exec(hand.style.transform)?.[1]),
  )

afterEach(() => {
  vi.useRealTimers()
})

describe('dialOf', () => {
  it.each(SHAPES)('has a %s edge that is closed, even, and inside its box', (shape) => {
    const { rim, width, height } = dialOf(shape, 'marks')
    const edge = spots(rim[0]?.path ?? '')
    const gaps = edge.map(([x, y], i) => {
      const [nextX, nextY] = edge[(i + 1) % edge.length] ?? [0, 0]
      return Math.hypot(nextX - x, nextY - y)
    })
    expect(Math.max(...gaps)).toBeLessThan(5.6)
    expect(Math.min(...gaps)).toBeGreaterThan(3)
    for (const [x, y] of rim.flatMap(({ path }) => spots(path))) {
      expect(Math.abs(x)).toBeLessThan(width)
      expect(Math.abs(y)).toBeLessThan(height)
    }
  })

  it('keeps the hands clear of the numbers in every shape', () => {
    for (const shape of SHAPES)
      for (const face of ['numbers', 'quarters', 'roman'] as const) {
        const { face: signs, hands, scale } = dialOf(shape, face)
        const words = spots(signs.at(-1)?.path ?? '').map(([x, y]) => Math.hypot(x, y))
        const tips = spots(hands.second[0]?.path ?? '').map(([, y]) => -y * scale)
        expect(Math.min(...words), `${shape} ${face}`).toBeGreaterThan(Math.max(...tips) - 2)
      }
  })
})

describe('caseOf', () => {
  it.each(['cuckoo', 'watch'] as const)('keeps every dot of a %s in its box', (shape) => {
    const around = caseOf(shape)
    if (!around) throw new Error('It has none.')
    const { width, top, foot, body, trim, weights } = around
    for (const { size, path } of [...body, ...trim])
      for (const [x, y] of spots(path)) {
        expect(Math.abs(x) + size / 2).toBeLessThanOrEqual(width)
        expect(y - size / 2).toBeGreaterThanOrEqual(-top)
        expect(y + size / 2).toBeLessThanOrEqual(foot)
        // Nothing is on the dial, of which the edge has its own dots.
        expect(Math.hypot(x, y), `${x} ${y}`).toBeGreaterThan(shape === 'cuckoo' ? 77 : 85)
      }
    for (const { path } of weights?.dots ?? [])
      for (const [, y] of spots(path)) expect(y).toBeLessThan(weights?.foot ?? 0)
  })

  it('has a bird that stands on its board, and a door with two equal halves', () => {
    const { bird, left, right, feet } = cuckoo()
    for (const [, y] of spots(bird[0]?.path ?? '')) expect(y).toBeLessThan(feet)
    expect(spots(left[0]?.path ?? '')).toEqual(spots(right[0]?.path ?? '').map(([x, y]) => [-x, y]))
  })
})

describe('the cuckoo', () => {
  const isOut = () => document.querySelector('.dz-wall-clock-cuckoo')?.hasAttribute('data-out')
  const nods = () =>
    document.querySelector<SVGGElement>('.dz-wall-clock-nod')?.style.animationIterationCount
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms))

  it('comes on the hour, as often as it strikes, and goes in again', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 14, 59, 58) })
    render(<WallClock shape="cuckoo" timeZone="UTC" />)
    wait(1000)
    expect(isOut()).toBe(false)
    wait(1000)
    expect(isOut()).toBe(true)
    // Three times down, and up again.
    expect(nods()).toBe('6')
    wait(6000)
    expect(isOut()).toBe(false)
  })

  it('does not come for another zone, nor by itself in calm', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 14, 0, 20) })
    const { rerender } = render(<WallClock shape="cuckoo" timeZone="UTC" />)
    rerender(<WallClock shape="cuckoo" timeZone="Europe/Paris" />)
    wait(1000)
    expect(isOut()).toBe(false)
    vi.setSystemTime(Date.UTC(2026, 11, 24, 14, 59, 58))
    rerender(
      <Dotzy motion="calm">
        <WallClock shape="cuckoo" timeZone="UTC" />
      </Dotzy>,
    )
    wait(4000)
    expect(isOut()).toBe(false)
  })

  it.each(['lively', 'off'] as const)('comes when it is called, in %s', (motion) => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 14, 20, 0) })
    const { unmount } = render(
      <Dotzy motion={motion}>
        <WallClock shape="cuckoo" timeZone="UTC" cuckooLabel="Wake it" />
      </Dotzy>,
    )
    act(() => screen.getByRole('button', { name: 'Wake it' }).click())
    expect(isOut()).toBe(true)
    wait(3000)
    expect(isOut()).toBe(false)
    act(() => screen.getByRole('button').click())
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('lives in no other clock', () => {
    render(<WallClock shape="watch" pendulum />)
    expect(screen.queryByRole('button')).toBeNull()
    expect(document.querySelector('.dz-wall-clock-pendulum')).toBeNull()
  })
})

describe('WallClock', () => {
  it('says the time in its zone, and is not announced', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 18, 19, 7) })
    render(<WallClock timeZone="Asia/Kolkata" />)
    const clock = screen.getByRole('time')
    expect(clock.getAttribute('datetime')).toBe('23:49')
    expect(clock.textContent).toMatch(/^(23|11):49/)
    expect(document.querySelector('[aria-live], [role=status], [role=timer]')).toBeNull()
  })

  it('has its hands where the time is, and never turns one back', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 15, 30, 0) })
    render(<WallClock timeZone="UTC" />)
    expect(turns()).toEqual([105, 180, 0])
    for (let i = 0; i < 59; i++) act(() => vi.advanceTimersByTime(1000))
    expect(turns()[2]).toBe(354)
    act(() => vi.advanceTimersByTime(1000))
    expect(turns()).toEqual([105.5, 186, 360])
  })

  it('has no hand for seconds when nobody asked for one', () => {
    vi.useFakeTimers({ now: Date.UTC(2026, 11, 24, 15, 30, 40) })
    render(<WallClock timeZone="UTC" seconds={false} />)
    expect(turns()).toEqual([105, 180])
  })

  it.each(FACES)('draws its %s face without scripts, and no time', async (face) => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const box = document.createElement('div')
    document.body.append(box)
    box.innerHTML = renderToString(<WallClock face={face} pendulum />)
    expect(box.textContent).toBe('')
    expect(box.querySelector('time')?.hasAttribute('datetime')).toBe(false)
    expect(turns()).toEqual([])
    expect(box.querySelectorAll('.dz-wall-clock-face path').length).toBeGreaterThan(1)
    const root = await act(async () => hydrateRoot(box, <WallClock face={face} pendulum />))
    expect(turns()).toHaveLength(3)
    expect(error).not.toHaveBeenCalled()
    act(() => root.unmount())
    box.remove()
    error.mockRestore()
  })
})
