import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { keepsToScenes, watchCanvas } from '../dot-morph/scene.test.helper'
import type { Motion } from '../engine/wire'
import { Dotzy } from '../look/provider'
import { WireCloth } from '.'
import { Cloth } from './cloth'
import { Net } from './net'

afterEach(stop)
keepsToScenes(<WireCloth label="A net" />)

const box = { left: 20, top: 20, width: 400, height: 200 }
const made = (hang: 'top' | 'side' | 'corners' = 'top') => new Cloth(17, 9, box, hang, 1.1)
const run = (cloth: Cloth, seconds: number, wind = 0) => {
  let moves = true
  for (let i = 0; i < seconds * 60 && moves; i++) moves = cloth.step(1 / 60, i / 60, wind)
  return moves
}

describe('the cloth', () => {
  it.each(['top', 'side', 'corners'] as const)('stays on its hooks in a storm: %s', (hang) => {
    const cloth = made(hang)
    const before = cloth.at.slice()
    run(cloth, 12, 2)
    let hooks = 0
    for (let knot = 0; knot < 17 * 9; knot++) {
      expect(Number.isFinite(cloth.at[knot * 3])).toBe(true)
      // Nothing flies out of the box by more than its own length.
      expect(Math.abs((cloth.at[knot * 3 + 1] ?? 0) - 120)).toBeLessThan(420)
      if (!cloth.isHook(knot)) continue
      hooks++
      expect(cloth.at[knot * 3]).toBe(before[knot * 3])
    }
    expect(hooks).toBe({ top: 4, side: 9, corners: 2 }[hang])
  })

  it('comes to rest without wind, also after a pull', () => {
    const cloth = made()
    expect(run(cloth, 40)).toBe(false)
    const knot = cloth.nearest(220, 200, 60)
    expect(knot).not.toBeNull()
    cloth.hold(knot ?? 0, 420, 320)
    run(cloth, 1)
    expect(cloth.at[(knot ?? 0) * 3]).toBeGreaterThan(260)
    cloth.letGo()
    expect(run(cloth, 40)).toBe(false)
  })

  it('has no knot far away from it, and none on a hook', () => {
    const cloth = made()
    expect(cloth.nearest(2000, 2000, 34)).toBeNull()
    expect(cloth.isHook(cloth.nearest(20, 20, 40) ?? 0)).toBe(false)
  })
})

describe('the wind', () => {
  const made = (hang: 'top' | 'side') => {
    const net = new Net()
    net.show({ hang, wind: 2, color: 'accent', flat: false })
    net.fit(360, 270, true)
    const dots = () => {
      const found: [number, number][] = []
      net.draw({ dot: (x, y) => found.push([x, y]) })
      return found
    }
    return { net, dots }
  }

  it.each(['top', 'side'] as const)('keeps a %s cloth in its box in a storm', (hang) => {
    const { net, dots } = made(hang)
    let [left, right, top, foot] = [360, 0, 270, 0]
    for (let i = 0; i < 150; i++) {
      net.step(1 / 30, 'lively')
      if (i % 10) continue
      for (const [x, y] of dots()) {
        ;[left, right] = [Math.min(left, x), Math.max(right, x)]
        ;[top, foot] = [Math.min(top, y), Math.max(foot, y)]
      }
    }
    expect(Math.min(left, top)).toBeGreaterThan(-4)
    expect(right).toBeLessThan(364)
    expect(foot).toBeLessThan(274)
  })

  it('leaves it as it is when it is paused, and a flag out after a stroke', () => {
    const { net, dots } = made('side')
    net.step(0.5, 'lively')
    const before = dots()
    expect(net.step(1 / 60, 'calm')).toBe(false)
    expect(dots()).toEqual(before)
    net.stroke({ x: 180, y: 90 }, 40, 20)
    let frames = 0
    while (net.step(1 / 60, 'calm') && frames < 60 * 40) frames++
    expect(frames).toBeLessThan(60 * 40)
    const right = Math.max(...dots().map(([x]) => x))
    expect(right).toBeGreaterThan(Math.max(...before.map(([x]) => x)) * 0.8)
  })
})

describe('WireCloth', () => {
  const page = (motion: Motion) => (
    <Dotzy motion={motion}>
      <WireCloth shape={{ text: 'Hello' }} />
    </Dotzy>
  )
  const view = () => document.querySelector('.dz-wire-cloth-view') ?? document.body
  // The boxes of the test browser are 0 wide on the screen, so places are shares of the box.
  const press = (type: string, x: number, y: number, buttons = 1) =>
    fireEvent(
      view(),
      Object.assign(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, buttons }), {
        pointerId: 1,
        pointerType: 'mouse',
      }),
    )

  it('has the words of its shape as a name', () => {
    render(page('off'))
    expect(screen.getByRole('figure', { name: 'Hello' })).toBeDefined()
  })

  it('is pulled and let go, and rests again in calm', async () => {
    vi.useFakeTimers()
    // Small, because it takes many frames until it rests, and every one is drawn.
    sizeOf(160, 104)
    watchCanvas()
    HTMLElement.prototype.setPointerCapture ??= () => {}
    const letGo = vi.spyOn(Net.prototype, 'letGo')
    render(page('calm'))
    await pass(0.3)
    expect(vi.getTimerCount()).toBe(0)
    press('pointerdown', 0.5, 0.4)
    expect((view() as HTMLElement).dataset.held).toBeDefined()
    press('pointermove', 0.62, 0.55)
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    // Let go outside of the window: nobody told, and no button is down any more.
    press('pointermove', 0.63, 0.55, 0)
    expect(letGo).toHaveBeenCalled()
    expect((view() as HTMLElement).dataset.held).toBeUndefined()
    await pass(40)
    expect(vi.getTimerCount()).toBe(0)
  })

  it('cannot be pulled in off', () => {
    sizeOf(400, 260)
    watchCanvas()
    render(page('off'))
    press('pointerdown', 0.5, 0.4)
    expect((view() as HTMLElement).dataset.held).toBeUndefined()
  })

  it('takes odd values, and boxes of every size', async () => {
    vi.useFakeTimers()
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    watchCanvas()
    for (const [width, height] of [
      [1, 1],
      [2400, 40],
      [30, 1500],
    ] as const) {
      sizeOf(width, height)
      const { unmount } = render(<WireCloth wind={Number.NaN} hang={'up' as never} />)
      await pass(0.2)
      unmount()
    }
    await pass(0.1)
    expect(wrong).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
