import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import { Dotzy } from '../look/provider'
import { Dot3D, type Dot3DPoint } from '.'
import { Body, type BodyLook } from './body'
import { solidOf } from './solid'

afterEach(stop)
keepsToScenes(<Dot3D />)

const shapes = ['cube', 'sphere', 'torus', 'knot'] as const
/** The dots of a list, three numbers each. */
const each = (list: Float32Array) =>
  Array.from({ length: list.length / 3 }, (_, i) => [...list.slice(i * 3, i * 3 + 3)])

describe('the shapes', () => {
  it.each(shapes)('%s is as large as the others, and looks out everywhere', (shape) => {
    const { at, out } = solidOf(shape, 0.06)
    const far = each(at).map((dot) => Math.hypot(...dot))
    expect(Math.max(...far)).toBeGreaterThan(0.85)
    expect(Math.max(...far)).toBeLessThan(1.15)
    for (const way of each(out)) expect(Math.hypot(...way)).toBeCloseTo(1, 3)
    const dots = each(at)
    expect(dots.length).toBeGreaterThan(700)
    expect(new Set(dots.map((dot) => dot.map((n) => n.toFixed(4)).join())).size).toBe(dots.length)
  })

  it('moves points of the page to the middle, and leaves out what is none', () => {
    const { at } = solidOf(
      [[100, 100, 100], null, ['a', 2, 3], [Number.NaN, 0, 0], [300, 100, 100]],
      1,
    )
    expect(each(at).toSorted((a, b) => (a[0] ?? 0) - (b[0] ?? 0))).toEqual([
      [-1, 0, 0],
      [1, 0, 0],
    ])
    expect(solidOf([], 1).at).toHaveLength(0)
    expect(solidOf([[4, 4, 4]], 1).at).toEqual(new Float32Array(3))
  })
})

describe('the body', () => {
  const made = (shape: (typeof shapes)[number]) => {
    const body = new Body()
    body.show({ shape, speed: 0, color: 'accent' })
    body.fit(400, 400, true)
    const dots = () => {
      const found: { x: number; y: number; strength: number }[] = []
      body.draw({ dot: (x, y, _radius, strength) => found.push({ x, y, strength }) })
      return found
    }
    return { body, dots }
  }

  it.each(shapes)('hides the far side of a %s, and no more', (shape) => {
    const { dots } = made(shape)
    const all = solidOf(shape, 6 / 160).at.length / 3
    // A little less than half faces the eye. A knot also hides parts of itself.
    expect(dots().length / all).toBeGreaterThan(shape === 'knot' ? 0.28 : 0.33)
    expect(dots().length / all).toBeLessThan(0.52)
  })

  it('is lit from where somebody points', () => {
    const { body, dots } = made('sphere')
    const right = () =>
      dots().reduce((sum, { x, strength }) => sum + (x > 200 ? strength : -strength), 0)
    const before = right()
    body.pointer.to({ x: 380, y: 200 })
    for (let i = 0; i < 60; i++) body.step(1 / 60, 'calm')
    expect(before).toBeLessThan(0)
    expect(right()).toBeGreaterThan(0)
  })

  it('goes over from one shape into another, also when it changes on the way', () => {
    const { body, dots } = made('cube')
    const cube = dots().length
    for (const shape of ['torus', 'knot', 'sphere', 'cube'] as const) {
      body.show({ shape, speed: 0, color: 'accent' })
      expect(body.step(0.3, 'lively')).toBe(true)
      expect(dots().length).toBeGreaterThan(300)
    }
    for (let i = 0; i < 60; i++) body.step(0.05, 'lively')
    expect(dots()).toHaveLength(cube)
    expect(body.step(0.05, 'lively')).toBe(false)
  })
})

describe('a change of shape', () => {
  const look = (shape: BodyLook['shape']): BodyLook => ({ shape, speed: 0, color: 'accent' })
  const made = () => {
    const body = new Body()
    body.show(look('cube'))
    body.fit(400, 400, true)
    const places = () => {
      const found: number[] = []
      body.draw({ dot: (x, y) => found.push(Math.round(x), Math.round(y)) })
      return found
    }
    return { body, places }
  }

  it('starts from the dots as they are, also in the middle of one', () => {
    const { body, places } = made()
    body.show(look('sphere'))
    body.step(0.7, 'lively')
    const before = places()
    body.show(look('torus'))
    const after = places()
    // The same dots in the same places, but for those that are now seen from behind.
    const spots = (list: number[]) =>
      new Set(list.flatMap((x, i) => (i % 2 ? [] : [`${x} ${list[i + 1]}`])))
    const known = spots(before)
    const kept = [...spots(after)].filter((spot) => known.has(spot))
    expect(kept.length / spots(after).size).toBeGreaterThan(0.99)
  })

  it('is none for a list that says the same', () => {
    const { body } = made()
    const list = (): Dot3DPoint[] => [
      [0, 0, 0],
      [1, 1, 1],
    ]
    body.show(look(list()))
    for (let i = 0; i < 60; i++) body.step(0.05, 'lively')
    body.show(look(list()))
    expect(body.step(0.05, 'lively')).toBe(false)
  })
})

describe('Dot3D', () => {
  it('is named by its shape, and says how it is turned', () => {
    const { rerender } = render(<Dot3D shape="torus" />)
    expect(screen.getByRole('figure', { name: 'Ring' })).toBeDefined()
    expect(screen.getByRole('group').getAttribute('aria-describedby')).toBeTruthy()
    rerender(<Dot3D points={[[0, 0, 0]]} label="Our model" />)
    expect(screen.getByRole('figure', { name: 'Our model' })).toBeDefined()
  })

  it('is turned with the arrow keys, and leaves other keys to the page', async () => {
    vi.useFakeTimers()
    sizeOf(300, 300)
    watchCanvas()
    render(
      <Dotzy motion="calm">
        <Dot3D />
      </Dotzy>,
    )
    await pass(0.2)
    const view = screen.getByRole('group')
    expect(vi.getTimerCount()).toBe(0)
    expect(fireEvent.keyDown(view, { key: 'Tab' })).toBe(true)
    expect(fireEvent.keyDown(view, { key: 'ArrowLeft' })).toBe(false)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    await pass(3)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('takes odd values, and a very long list', async () => {
    vi.useFakeTimers()
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    sizeOf(200, 200)
    watchCanvas()
    const odd = (value: unknown) => value as never
    const many: Dot3DPoint[] = Array.from({ length: 200_000 }, (_, i) => [i % 100, i % 77, i % 31])
    for (const points of [null, 'text', 3, [], many]) {
      const { unmount } = render(<Dot3D points={odd(points)} speed={Number.NaN} />)
      await pass(0.1)
      unmount()
    }
    render(<Dot3D shape={odd('constructor')} />)
    await pass(0.1)
    act(() => screen.getByRole('button', { name: 'Stop turning' }).click())
    expect(wrong).not.toHaveBeenCalled()
  })
})
