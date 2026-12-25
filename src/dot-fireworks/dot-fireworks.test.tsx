import { act, fireEvent, render, screen } from '@testing-library/react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { fakeLetters } from '../dot-morph/letters.test.helper'
import type { Cloud } from '../dot-morph/swarm'
import { Dotzy } from '../look/provider'
import { DotFireworks, useFireworks } from '.'
import { Flashes, KINDS, Sky } from './sky'

const LOOK = { width: 900, height: 500, gap: 6, colors: [0xff0000, 0x00ff00, 0x0000ff] }

/** Letters are a block of dots here. */
const words: Cloud = {
  x: Float32Array.from({ length: 400 }, (_, i) => 200 + (i % 80) * 6),
  y: Float32Array.from({ length: 400 }, (_, i) => 220 + Math.floor(i / 80) * 6),
  radius: new Float32Array(400).fill(2.5),
  color: new Uint32Array(400).fill(0xffffff),
}
const homes = new Set(Array.from(words.x, (x, i) => `${x},${words.y[i]}`))

function skyOf(): Sky {
  const sky = new Sky()
  sky.look = LOOK
  return sky
}
/** Every dot that is drawn, except faint ones such as tails. */
function dotsOf(sky: Sky): [number, number][] {
  const found: [number, number][] = []
  sky.draw((x, y, _radius, strength) => {
    if (strength > 0.55) found.push([x, y])
  })
  return found
}
const inLetters = (sky: Sky) =>
  dotsOf(sky).filter(([x, y]) => homes.has(`${Math.round(x)},${Math.round(y)}`)).length
/** Runs for this many seconds, and says when nothing was left to do. */
function run(sky: Sky, seconds: number): number {
  for (let i = 0; i < seconds * 60; i++) if (!sky.step(1 / 60)) return i / 60
  return seconds
}
/** The most bursts that go off within any one second. */
const mostInASecond = (times: readonly number[]) =>
  times.reduce(
    (most, at) => Math.max(most, times.filter((other) => other >= at && other < at + 1).length),
    0,
  )

afterEach(stop)

describe('the sky', () => {
  it('writes the words with sparks, holds them, lets them go, and is then empty', () => {
    const sky = skyOf()
    sky.start({ words, bursts: 0 })
    run(sky, 1)
    expect(inLetters(sky)).toBe(0)
    run(sky, 5)
    expect(inLetters(sky)).toBeGreaterThan(390)
    const end = run(sky, 20)
    expect(end).toBeLessThan(10)
    expect(sky.length).toBe(0)
  })

  it('never has more than three bursts in a second, however often somebody presses', () => {
    const sky = skyOf()
    const wentOff: number[] = []
    let now = 0
    const { burst } = sky
    sky.burst = (...how) => {
      wentOff.push(now)
      burst.apply(sky, how)
    }
    sky.start({ words, bursts: 8 })
    let taken = 0
    for (let i = 0; i < 60 * 8; i++) {
      now = i / 60
      if (sky.press(100 + (i % 700), 100 + (i % 200))) taken++
      sky.step(1 / 60)
    }
    expect(taken).toBeGreaterThan(8)
    // Most presses are forgotten, or they would still go off a minute later.
    expect(taken).toBeLessThan(40)
    expect(wentOff.length).toBeGreaterThan(8)
    expect(mostInASecond(wentOff)).toBeLessThanOrEqual(3)
  })

  it('brings all of its words before it lets them go, however busy the page is', () => {
    const flashes = new Flashes()
    let now = 0
    const skies = Array.from({ length: 4 }, () => new Sky(flashes, () => now))
    for (const sky of skies) {
      sky.look = LOOK
      sky.start({ words, bursts: 8 })
    }
    const most = skies.map(() => 0)
    for (; now < 40; now += 1 / 60)
      skies.forEach((sky, i) => {
        sky.step(1 / 60)
        most[i] = Math.max(most[i] ?? 0, inLetters(sky))
      })
    for (const letters of most) expect(letters).toBeGreaterThan(390)
  })

  it('has bursts that slow down in the air and fall', () => {
    for (const kind of KINDS) {
      const sky = skyOf()
      sky.burst(kind, 400, 200, 100, 0xff0000)
      const reach = () =>
        dotsOf(sky).reduce((most, [x, y]) => Math.max(most, Math.hypot(x - 400, y - 200)), 0)
      run(sky, 0.2)
      const early = reach()
      run(sky, 0.2)
      const later = reach()
      expect(early).toBeGreaterThan(25)
      expect(later - early).toBeLessThan(early)
      expect(later).toBeLessThan(170)
      expect(run(sky, 10)).toBeLessThan(5)
      expect(sky.length).toBe(0)
    }
  })

  it('never has more dots than a phone can draw', () => {
    const sky = skyOf()
    for (let i = 0; i < 200; i++) sky.burst('ball', 400, 200, 150, 0)
    run(sky, 0.5)
    expect(sky.length).toBeLessThanOrEqual(3400)
    sky.write(words)
    expect(inLetters(sky)).toBeGreaterThan(300)
  })

  it('is a picture without movement for those who want none, with nothing over the words', () => {
    const sky = skyOf()
    sky.still(words)
    const before = dotsOf(sky)
    expect(inLetters(sky)).toBe(400)
    expect(sky.length).toBeGreaterThan(500)
    const near = before.filter(
      ([x, y]) => x > 200 && x < 670 && y > 221 && y < 243 && !homes.has(`${x},${y}`),
    )
    expect(near).toEqual([])
  })
})

describe('DotFireworks', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fakeCanvases()
    sizeOf(240, 120)
  })

  it('is the words in the HTML of a server', () => {
    const html = renderToString(<DotFireworks>Happy birthday, {'Mira'}</DotFireworks>)
    expect(html).toContain('>Happy birthday, Mira</span>')
    expect(html).not.toContain('dz-hidden')
    expect(html).not.toMatch(/<(canvas|button)/)
  })

  it('plays on a page that came from a server', async () => {
    const page = <DotFireworks>Hi</DotFireworks>
    const home = document.body.appendChild(document.createElement('div'))
    home.innerHTML = renderToString(page)
    const start = vi.spyOn(Sky.prototype, 'start')
    let leave = () => {}
    act(() => {
      const root = hydrateRoot(home, page)
      leave = () => root.unmount()
    })
    await pass(3)
    expect(start).toHaveBeenCalledTimes(1)
    act(leave)
    home.remove()
  })

  it('has its words as text once, and works without any', async () => {
    const { container, rerender } = render(<DotFireworks>Happy birthday, {'Mira'}</DotFireworks>)
    expect(container.textContent).toBe('Happy birthday, Mira')
    rerender(<DotFireworks />)
    await pass(1)
    expect(container.textContent).toBe('')
  })

  it('says once when the last show is over, and then rests', async () => {
    const onEnd = vi.fn()
    render(<DotFireworks onEnd={onEnd}>Hi</DotFireworks>)
    await pass(6)
    expect(onEnd).not.toHaveBeenCalled()
    await pass(12)
    expect(onEnd).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('button')).toBeNull()
    const frames = vi.spyOn(window, 'requestAnimationFrame')
    await pass(3)
    frames.mockClear()
    await pass(2)
    expect(frames).not.toHaveBeenCalled()
  })

  it('plays as often as it is told, or on and on', async () => {
    const [twice, endless] = [vi.fn(), vi.fn()]
    render(<DotFireworks shows={2} onEnd={twice} />)
    render(<DotFireworks shows="endless" onEnd={endless} />)
    await pass(9)
    expect(twice).not.toHaveBeenCalled()
    await pass(16)
    expect(twice).toHaveBeenCalledTimes(1)
    await pass(30)
    expect(endless).not.toHaveBeenCalled()
  })

  it('shares its limit of flashes with every other sky of the page', async () => {
    const wentOff: number[] = []
    const { burst } = Sky.prototype
    vi.spyOn(Sky.prototype, 'burst').mockImplementation(function (this: Sky, ...how) {
      wentOff.push(performance.now() / 1000)
      burst.apply(this, how)
    })
    render(
      <>
        <DotFireworks shows="endless" />
        <DotFireworks shows="endless" />
        <DotFireworks shows="endless" />
      </>,
    )
    await pass(3)
    // One that was stopped comes back with rockets that nobody has counted on.
    const [button] = screen.getAllByRole('button')
    if (button) fireEvent.click(button)
    await pass(2.3)
    if (button) fireEvent.click(button)
    await pass(12)
    expect(wentOff.length).toBeGreaterThan(15)
    expect(mostInASecond(wentOff)).toBeLessThanOrEqual(3)
  })

  it('can be stopped in the air, and goes on from there', async () => {
    const onEnd = vi.fn()
    render(<DotFireworks onEnd={onEnd}>Hi</DotFireworks>)
    await pass(2)
    fireEvent.click(screen.getByRole('button', { name: 'Stop the fireworks' }))
    await pass(30)
    expect(onEnd).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Go on with the fireworks' }))
    await pass(16)
    expect(onEnd).toHaveBeenCalledTimes(1)
  })

  it('keeps a picture when its size changes while it is stopped, and then plays', async () => {
    let resized = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: () => void) {
          resized = tell
        }
        observe() {}
        disconnect() {}
      },
    )
    const read = fakeCanvases()
    const start = vi.spyOn(Sky.prototype, 'start')
    const { container } = render(<DotFireworks>Hi</DotFireworks>)
    await pass(2)
    fireEvent.click(screen.getByRole('button', { name: 'Stop the fireworks' }))
    await pass(0.1)
    sizeOf(300, 150)
    act(resized)
    await pass(1)
    const ink = read(container.querySelector('canvas'), 30).reduce((sum, dot) => sum + dot.ink, 0)
    expect(ink).toBeGreaterThan(20)
    expect(start).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Go on with the fireworks' }))
    await pass(0.5)
    expect(start).toHaveBeenCalledTimes(2)
  })

  it.each(['calm', 'off'] as const)(
    'stands still in %s motion, and is over at once',
    async (motion) => {
      const onEnd = vi.fn()
      const launch = vi.spyOn(Sky.prototype, 'launch')
      const still = vi.spyOn(Sky.prototype, 'still')
      const { container } = render(
        <Dotzy motion={motion}>
          <DotFireworks shows="endless" onEnd={onEnd}>
            Hi
          </DotFireworks>
        </Dotzy>,
      )
      await pass(1)
      fireEvent.pointerDown(container.querySelector('.dz-dot-fireworks') ?? document.body)
      await pass(1)
      expect(still).toHaveBeenCalled()
      expect(launch).not.toHaveBeenCalled()
      expect(onEnd).toHaveBeenCalledTimes(1)
      expect(screen.queryByRole('button')).toBeNull()
    },
  )

  it('has its button again when movement is wanted after all', async () => {
    const onEnd = vi.fn()
    const page = (motion: 'calm' | 'lively', shows: number | 'endless') => (
      <Dotzy motion={motion}>
        <DotFireworks shows={shows} onEnd={onEnd} />
      </Dotzy>
    )
    const { rerender } = render(page('calm', 'endless'))
    await pass(1)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(page('lively', 'endless'))
    await pass(1)
    expect(screen.getByRole('button', { name: 'Stop the fireworks' })).toBeTruthy()
    rerender(page('lively', 1))
    await pass(20)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('plays again for other words, also when the show before is over', async () => {
    const start = vi.spyOn(Sky.prototype, 'start')
    const onEnd = vi.fn()
    const { rerender } = render(<DotFireworks onEnd={onEnd}>Hi</DotFireworks>)
    await pass(18)
    expect(onEnd).toHaveBeenCalledTimes(1)
    rerender(<DotFireworks onEnd={onEnd}>Ho</DotFireworks>)
    await pass(1)
    expect(start).toHaveBeenCalledTimes(2)
    expect(screen.getByRole('button', { name: 'Stop the fireworks' })).toBeTruthy()
    await pass(18)
    expect(onEnd).toHaveBeenCalledTimes(2)
  })

  it('sends a rocket to a press, also when the show is over', async () => {
    const press = vi.spyOn(Sky.prototype, 'press')
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(10, 20, 240, 120),
    )
    const { container } = render(<DotFireworks shows={0}>Hi</DotFireworks>)
    await pass(1)
    fireEvent.pointerDown(container.firstElementChild ?? document.body, {
      clientX: 110,
      clientY: 70,
    })
    expect(press).toHaveBeenCalledWith(100, 50)
    expect(press).toHaveLastReturnedWith(true)
  })

  it('leaves presses on its own buttons and on what is in front to them', async () => {
    const press = vi.spyOn(Sky.prototype, 'press')
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 240, 120),
    )
    render(
      <DotFireworks shows="endless" front={<button type="button">Again</button>}>
        Hi
      </DotFireworks>,
    )
    await pass(1)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Again' }))
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Stop the fireworks' }))
    expect(press).not.toHaveBeenCalled()
  })

  it('shows the real words when sparks cannot write them', async () => {
    fakeLetters()
    const long = 'a'.repeat(240)
    const start = vi.spyOn(Sky.prototype, 'start')
    const { rerender } = render(<DotFireworks>{long}</DotFireworks>)
    await pass(1)
    expect(screen.getByText(long).className).not.toContain('dz-hidden')
    expect(start).toHaveBeenCalledTimes(1)
    rerender(<DotFireworks>Hi</DotFireworks>)
    await pass(1)
    expect(screen.getByText('Hi').className).toContain('dz-hidden')
  })

  it('survives any number of shows', async () => {
    for (const shows of [Number.NaN, -3, 0.5]) {
      const { unmount } = render(<DotFireworks shows={shows}>Hi</DotFireworks>)
      await pass(0.5)
      unmount()
    }
  })
})

function Publish({ words, done }: { words?: string; done: () => void }) {
  const fireworks = useFireworks()
  return (
    <button type="button" onClick={() => fireworks(words).then(done)}>
      publish
    </button>
  )
}
const over = () => document.querySelector('.dz-dot-fireworks-over')

describe('useFireworks', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    fakeCanvases()
    sizeOf(240, 120)
  })

  it('plays over the page, says the words, leaves the focus alone, and tells when it is over', async () => {
    const done = vi.fn()
    render(
      <Dotzy>
        <Publish words="it is online" done={done} />
      </Dotzy>,
    )
    const button = screen.getByRole('button')
    button.focus()
    fireEvent.click(button)
    expect(screen.getByRole('status').textContent).toBe('')
    await pass(0.5)
    expect(screen.getByRole('status').textContent).toBe('it is online')
    expect(over()?.parentElement?.hasAttribute('data-dz-portal')).toBe(true)
    expect(document.activeElement).toBe(button)
    await pass(5)
    expect(done).not.toHaveBeenCalled()
    await pass(13)
    expect(done).toHaveBeenCalledTimes(1)
    await pass(1)
    expect(over()).toBeNull()
  })

  it('has one show at a time, and keeps the promise of the one before', async () => {
    const done = vi.fn()
    render(<Publish words="again" done={done} />)
    fireEvent.click(screen.getByRole('button'))
    await pass(1)
    fireEvent.click(screen.getByRole('button'))
    await pass(1)
    expect(done).toHaveBeenCalledTimes(1)
    expect(document.querySelectorAll('.dz-dot-fireworks-over')).toHaveLength(1)
    await pass(20)
    expect(done).toHaveBeenCalledTimes(2)
  })

  it('shows the real words when sparks cannot write them', async () => {
    fakeLetters()
    render(<Publish words={'a'.repeat(240)} done={() => {}} />)
    fireEvent.click(screen.getByRole('button'))
    await pass(1)
    expect(screen.getByRole('status').className).not.toContain('dz-hidden')
    await pass(18)
    expect(over()).toBeNull()
  })

  it('is over in time in a tab that nobody looks at', async () => {
    const done = vi.fn()
    render(<Publish words="it is online" done={done} />)
    fireEvent.click(screen.getByRole('button'))
    await pass(1)
    // Such a tab gets no frames.
    const held: FrameRequestCallback[] = []
    const frames = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => {
      return held.push(frame)
    })
    await pass(8)
    expect(done).not.toHaveBeenCalled()
    await pass(12)
    const [isDone, isThere] = [done.mock.calls.length, over()]
    frames.mockRestore()
    for (const frame of held) frame(performance.now())
    expect(isDone).toBe(1)
    expect(isThere).toBeNull()
  })

  it('plays anew when the phone is turned, and not when only its address bar goes', async () => {
    let resized = () => {}
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: () => void) {
          resized = tell
        }
        observe() {}
        disconnect() {}
      },
    )
    const done = vi.fn()
    const start = vi.spyOn(Sky.prototype, 'start')
    render(<Publish words="it is online" done={done} />)
    fireEvent.click(screen.getByRole('button'))
    await pass(8)
    sizeOf(240, 140)
    act(resized)
    await pass(0.5)
    expect(start).toHaveBeenCalledTimes(1)
    sizeOf(140, 240)
    act(resized)
    await pass(0.5)
    expect(start).toHaveBeenCalledTimes(2)
    // The new show has all of its time.
    await pass(9)
    expect(done).not.toHaveBeenCalled()
    await pass(10)
    expect(done).toHaveBeenCalledTimes(1)
  })

  it('shows the words without movement, and nothing at all when there are none', async () => {
    const done = vi.fn()
    const launch = vi.spyOn(Sky.prototype, 'launch')
    const { rerender } = render(
      <Dotzy motion="off">
        <Publish done={done} />
      </Dotzy>,
    )
    fireEvent.click(screen.getByRole('button'))
    expect(over()).toBeNull()
    await pass(0.1)
    expect(done).toHaveBeenCalledTimes(1)
    rerender(
      <Dotzy motion="off">
        <Publish words="it is online" done={done} />
      </Dotzy>,
    )
    fireEvent.click(screen.getByRole('button'))
    await pass(1)
    expect(over()).toBeTruthy()
    await pass(3)
    expect(over()).toBeNull()
    expect(done).toHaveBeenCalledTimes(2)
    expect(launch).not.toHaveBeenCalled()
  })
})
