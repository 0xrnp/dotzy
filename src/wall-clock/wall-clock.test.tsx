import { act, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { WallClock, type WallClockFace, type WallClockShape } from '.'
import { dialOf } from './dial'

const SHAPES: WallClockShape[] = [
  'round',
  'square',
  'octagon',
  'oval',
  'arch',
  'flower',
  'sunburst',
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
