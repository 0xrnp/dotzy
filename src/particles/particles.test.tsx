import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import type { Motion } from '../engine/wire'
import { Dotzy } from '../look/provider'
import { type ParticlePattern, Particles, type ParticlesProps } from '.'
import { Hush } from './words'

const patterns: ParticlePattern[] = ['net', 'stars', 'snow', 'flow']

interface Mark {
  x: number
  y: number
  size: number
  alpha: number
}

/** The test browser has no canvas. This one remembers the dots of the last frame. */
function watch() {
  let marks: Mark[] = []
  let frames = 0
  const state = { globalAlpha: 1, fillStyle: '' }
  const add = (x: number, y: number, size: number) =>
    marks.push({ x, y, size, alpha: state.globalAlpha })
  const context = new Proxy(state, {
    get: (target, key) => {
      if (key in target) return Reflect.get(target, key)
      if (key === 'fillRect')
        return (x: number, y: number, size: number) => add(x + size / 2, y + size / 2, size)
      if (key === 'arc') return (x: number, y: number, radius: number) => add(x, y, radius * 2)
      if (key === 'clearRect')
        return () => {
          frames++
          marks = []
        }
      if (key === 'getImageData') return () => ({ data: [200, 200, 200, 255] })
      return () => {}
    },
    set: (target, key, value) => Reflect.set(target, key, value),
  })
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    context as unknown as RenderingContext,
  )
  return { marks: () => marks, frames: () => frames }
}

function show(props: ParticlesProps = {}, motion: Motion = 'lively') {
  return render(
    <Dotzy motion={motion}>
      <Particles data-testid="box" {...props} />
    </Dotzy>,
  )
}

beforeEach(() => {
  vi.useFakeTimers()
  sizeOf(600, 400)
})
afterEach(stop)

describe('Hush', () => {
  const screenOf = (left: number, top: number, right: number, bottom: number) => ({
    left,
    top,
    right,
    bottom,
  })

  it('is quiet behind words, loud away from them, and changes slowly in between', () => {
    const hush = new Hush([screenOf(200, 100, 300, 120)], screenOf(100, 50, 500, 350))
    expect(hush.at(150, 60)).toBe(0)
    expect(hush.at(350, 250)).toBe(1)
    const beside = hush.at(222, 60)
    expect(beside).toBeGreaterThan(0)
    expect(beside).toBeLessThan(1)
    // Outside of the box nothing is known, and nothing breaks.
    expect(hush.at(-50, 9000)).toBe(1)
  })
})

describe('Particles', () => {
  it.each(patterns)('%s moves by itself, and only on screen', async (pattern) => {
    const { marks } = watch()
    show({ pattern })
    await pass(0.2)
    const before = marks()
    expect(before.length).toBeGreaterThan(20)
    await pass(0.5)
    expect(marks()).not.toEqual(before)
  })

  it('goes on when the first frames come in no time', async () => {
    const { frames } = watch()
    // Browsers may give a frame the time from before it was asked for.
    const real = requestAnimationFrame
    let early = 10
    vi.stubGlobal('requestAnimationFrame', (run: FrameRequestCallback) =>
      real((now) => run(early-- > 0 ? 0 : now)),
    )
    show()
    await pass(1)
    // Now, because the clock that it stands for is gone when the test is over.
    vi.unstubAllGlobals()
    const drawn = frames()
    await pass(0.5)
    expect(frames()).toBeGreaterThan(drawn + 20)
  })

  it.each(patterns)('%s is a full, still picture in calm and without motion', async (pattern) => {
    const { marks, frames } = watch()
    for (const motion of ['calm', 'off'] as const) {
      const { unmount } = show({ pattern }, motion)
      await pass(0.3)
      const before = marks()
      const drawn = frames()
      expect(before.filter(({ alpha }) => alpha > 0.2).length).toBeGreaterThan(15)
      await pass(2)
      expect(marks()).toEqual(before)
      // It asks for no more frames, so nothing gets warm.
      expect(frames()).toBe(drawn)
      unmount()
    }
  })

  it('begins with the same picture every time', async () => {
    const { marks } = watch()
    const first = show({}, 'off')
    await pass(0.2)
    const before = marks()
    first.unmount()
    show({}, 'off')
    await pass(0.2)
    expect(marks()).toEqual(before)
  })

  it('answers the pointer in calm, and rests again', async () => {
    const { marks, frames } = watch()
    show({}, 'calm')
    await pass(0.3)
    const rest = marks().length
    const box = screen.getByTestId('box')
    fireEvent.pointerMove(box, { pointerType: 'touch', clientX: 300, clientY: 200 })
    await pass(0.5)
    expect(marks()).toHaveLength(rest)
    fireEvent.pointerMove(box, { pointerType: 'mouse', clientX: 300, clientY: 200 })
    await pass(1)
    expect(marks().length).toBeGreaterThan(rest + 20)
    fireEvent.pointerLeave(box)
    await pass(4)
    expect(marks()).toHaveLength(rest)
    const drawn = frames()
    await pass(1)
    expect(frames()).toBe(drawn)
  })

  it.each(patterns)('%s lights up where it is pressed, for a moment', async (pattern) => {
    const { marks, frames } = watch()
    show({ pattern }, 'calm')
    await pass(0.3)
    const light = () => marks().reduce((sum, { size, alpha }) => sum + size * alpha, 0)
    const rest = light()
    fireEvent.pointerDown(screen.getByTestId('box'), { clientX: 300, clientY: 200 })
    await pass(0.3)
    expect(light()).toBeGreaterThan(rest * 1.03)
    await pass(6)
    const drawn = frames()
    await pass(1)
    expect(frames()).toBe(drawn)
  })

  it('never takes a press from what is in it', async () => {
    vi.useRealTimers()
    const press = vi.fn()
    const down = vi.fn()
    render(
      <Particles className="mine" data-testid="field" onPointerDown={down}>
        <button type="button" onClick={press}>
          go
        </button>
      </Particles>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'go' }))
    expect(press).toHaveBeenCalledTimes(1)
    expect(down).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('field').className).toBe('dz-particles mine')
  })

  it('has as many dots as asked, and never more than 400', async () => {
    const { marks } = watch()
    const { rerender } = render(<Particles pattern="snow" count={0} />)
    await pass(0.2)
    const ground = marks().length
    const dots = async (count: number) => {
      rerender(<Particles pattern="snow" count={count} />)
      await pass(0.2)
      return marks().length - ground
    }
    expect(await dots(10)).toBeGreaterThan(5)
    const most = await dots(400)
    expect(await dots(1e9)).toBeLessThan(most * 1.3)
    expect(await dots(Number.POSITIVE_INFINITY)).toBeLessThan(most * 1.3)
  })

  it.each([
    { count: Number.NaN, speed: Number.NaN, reach: Number.NaN },
    { count: -4, speed: -1, reach: -3 },
    { count: 0 },
    { count: 1, reach: 0 },
    { count: 400, reach: 1e9, speed: 1e9 },
  ])('takes %o', async (props) => {
    const { marks } = watch()
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    for (const pattern of patterns) {
      const { unmount } = show({ pattern, ...props })
      await pass(0.4)
      expect(marks().every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y))).toBe(true)
      expect(marks().length).toBeLessThan(40_000)
      unmount()
    }
    expect(wrong).not.toHaveBeenCalled()
  })

  it.each(['swirl', 'toString', null])('takes a net for the pattern %s', async (pattern) => {
    const { marks } = watch()
    show({ pattern: pattern as never }, 'off')
    await pass(0.2)
    expect(marks().length).toBeGreaterThan(20)
  })

  it('shows its children without scripts, and hides the dots from assistive technology', () => {
    expect(renderToString(<Particles>words</Particles>)).toBe(
      '<div class="dz-particles"><span class="dz-particles-dots" aria-hidden="true"><canvas></canvas></span>words</div>',
    )
  })
})
