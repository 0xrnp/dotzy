import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { Dotzy } from '../look/provider'
import { DotMorph, type DotMorphShape } from '.'
import { fakeLetters } from './letters.test.helper'
import { pair } from './pair'
import type { Pen } from './scene'
import { gapFor, readViewBox, wrap } from './shape'
import { MorphStage } from './stage'
import { StillPicture } from './still'
import { type Cloud, Swarm } from './swarm'

afterEach(stop)

const cloud = (points: readonly (readonly [number, number])[], color = 0): Cloud => ({
  x: Float32Array.from(points, ([x]) => x),
  y: Float32Array.from(points, ([, y]) => y),
  radius: new Float32Array(points.length).fill(3),
  color: new Uint32Array(points.length).fill(color),
})
const grid = (count: number, left = 0, top = 0) =>
  cloud(
    Array.from({ length: count }, (_, i) => [left + (i % 20) * 8, top + Math.floor(i / 20) * 8]),
  )
/** The places of all dots, without the tails of fast ones. */
function dotsOf(swarm: Swarm): [number, number][] {
  const found: [number, number][] = []
  swarm.draw((x, y, _radius, strength) => {
    if (strength > 0.7) found.push([Math.round(x * 100) / 100, Math.round(y * 100) / 100])
  })
  return found.sort(([a, b], [c, d]) => a - c || b - d)
}
const sorted = ({ x, y }: Cloud) =>
  Array.from(x, (n, i): [number, number] => [n, y[i] ?? 0]).sort(([a, b], [c, d]) => a - c || b - d)
const run = (swarm: Swarm, seconds: number) => {
  for (let i = 0; i < seconds * 60; i++) if (!swarm.step(1 / 60)) return i / 60
  return seconds
}

describe('finding a place for every dot', () => {
  it('leaves a shape that did not change alone, whatever the order of its dots', () => {
    const from = grid(400)
    const mixed = sorted(from).map((_, i) => (i * 37) % 400)
    const to = cloud(mixed.map((i) => [from.x[i] ?? 0, from.y[i] ?? 0]))
    const pairs = pair(from, to)
    for (let i = 0; i < 400; i++) {
      const [a, b] = [pairs.from[i] ?? 0, pairs.to[i] ?? 0]
      expect([from.x[a], from.y[a]]).toEqual([to.x[b], to.y[b]])
    }
  })

  it('uses every dot of both, however many there are', () => {
    for (const [some, many] of [
      [1, 9],
      [7, 300],
      [300, 7],
      [299, 300],
    ] as const) {
      const pairs = pair(grid(some), grid(many, 500))
      expect(pairs.from.length).toBe(Math.max(some, many))
      expect(new Set(pairs.from).size).toBe(some)
      expect(new Set(pairs.to).size).toBe(many)
    }
    expect(pair(grid(0), grid(5)).from.length).toBe(0)
  })

  it('takes a much shorter way than the order of the dots', () => {
    const from = grid(400)
    const to = grid(400, 30, 10)
    const order = Array.from({ length: 400 }, (_, i) => (i * 37) % 400)
    const mixed = cloud(order.map((i) => [to.x[i] ?? 0, to.y[i] ?? 0]))
    const { from: a, to: b } = pair(from, mixed)
    const way = (i: number, j: number) =>
      Math.hypot((from.x[i] ?? 0) - (mixed.x[j] ?? 0), (from.y[i] ?? 0) - (mixed.y[j] ?? 0))
    let [found, naive] = [0, 0]
    for (let i = 0; i < 400; i++) {
      found += way(a[i] ?? 0, b[i] ?? 0)
      naive += way(i, i)
    }
    expect(found).toBeLessThan(naive * 0.6)
  })

  it('is done quickly when all dots are in one place', () => {
    const pile = cloud(Array.from({ length: 6000 }, () => [5, 5] as const))
    const start = performance.now()
    expect(pair(pile, grid(6000)).to.length).toBe(6000)
    expect(performance.now() - start).toBeLessThan(500)
  })
})

describe('the flight', () => {
  it('ends exactly in the new shape and then rests', () => {
    const swarm = new Swarm()
    swarm.place(grid(100))
    expect(swarm.resting).toBe(true)
    for (const next of [grid(260, 300, 40), grid(30, 10, 200)]) {
      swarm.fly(next, 0.5)
      expect(run(swarm, 8)).toBeLessThan(5)
      expect(dotsOf(swarm)).toEqual(sorted(next))
    }
  })

  it('splits dots from where one was, and melts them where one stays', () => {
    const swarm = new Swarm()
    swarm.place(cloud([[50, 50]]))
    swarm.fly(grid(40), 0)
    expect(new Set(dotsOf(swarm).map(String))).toEqual(new Set(['50,50']))
    run(swarm, 8)
    swarm.fly(cloud([[50, 50]]), 0)
    expect(swarm.length).toBe(40)
    run(swarm, 8)
    expect(swarm.length).toBe(1)
  })

  it('leaves in a wave from the left', () => {
    const swarm = new Swarm()
    const from = grid(20)
    swarm.place(from)
    swarm.fly(grid(20, 0, 300), 1)
    run(swarm, 0.5)
    const down = dotsOf(swarm).map(([, y]) => y)
    expect(down[0]).toBeGreaterThan(20)
    expect(down.at(-1)).toBe(0)
  })

  it('goes on from where the dots are, with the speed they have', () => {
    const swarm = new Swarm()
    swarm.place(cloud([[0, 0]]))
    swarm.fly(cloud([[600, 0]]), 0)
    run(swarm, 0.35)
    const [before = [0, 0]] = dotsOf(swarm)
    swarm.step(1 / 60)
    const [moved = [0, 0]] = dotsOf(swarm)
    swarm.fly(cloud([[0, 0]]), 0)
    expect(dotsOf(swarm)[0]).toEqual(moved)
    swarm.step(1 / 60)
    const [after = [0, 0]] = dotsOf(swarm)
    // Still to the right, and about as fast.
    expect(after[0] - moved[0]).toBeGreaterThan((moved[0] - before[0]) * 0.7)
  })

  it('is pushed aside by the pointer, rests there, and comes back', () => {
    const swarm = new Swarm()
    const shape = grid(200)
    swarm.place(shape)
    swarm.point({ x: 80, y: 40 })
    expect(run(swarm, 8)).toBeLessThan(6)
    const near = dotsOf(swarm).filter(([x, y]) => Math.hypot(x - 80, y - 40) < 12)
    expect(near).toEqual([])
    swarm.point(null)
    run(swarm, 8)
    expect(dotsOf(swarm)).toEqual(sorted(shape))
  })

  it('lets a ring through, and is still afterwards', () => {
    const swarm = new Swarm()
    const shape = grid(200)
    swarm.place(shape)
    swarm.ring({ x: 0, y: 0 }, 200)
    run(swarm, 0.2)
    expect(dotsOf(swarm)).not.toEqual(sorted(shape))
    run(swarm, 8)
    expect(dotsOf(swarm)).toEqual(sorted(shape))
  })

  it('stays finite after a long pause of the browser', () => {
    const swarm = new Swarm()
    swarm.place(grid(50))
    swarm.fly(grid(50, 900, 900), 0.1)
    for (let i = 0; i < 200; i++) swarm.step(0.1)
    expect(dotsOf(swarm)).toEqual(sorted(grid(50, 900, 900)))
  })
})

describe('reading shapes', () => {
  it('breaks words so that they are as large as possible', () => {
    const wide = (text: string) => text.length * 0.6
    expect(wrap(['good', 'bread'], wide, 6)).toEqual(['good bread'])
    expect(wrap(['good', 'bread'], wide, 1)).toEqual(['good', 'bread'])
    expect(wrap(['unbreakable'], wide, 1)).toEqual(['unbreakable'])
    expect(wrap([], wide, 1)).toEqual([])
  })

  it('breaks a word only when it is asked to, first where it has a sign for that', () => {
    const wide = (text: string) => text.length * 0.6
    const name = ['Wilhelmina-Alexandrina']
    expect(wrap(name, wide, 1.3)).toEqual(name)
    expect(wrap(name, wide, 1.3, 'signs')).toEqual(['Wilhelmina-', 'Alexandrina'])
    const long = 'a'.repeat(240)
    const lines = wrap([long], wide, 1.3, 'letters')
    expect(lines.length).toBeGreaterThan(8)
    expect(lines.join('').replaceAll('-', '')).toBe(long)
    // Signs of their own need no hyphen between them.
    expect(wrap(['\u6f22\u5b57\u6f22\u5b57'], wide, 1, 'letters').join('')).not.toContain('-')
  })

  it('has a view box and a distance for anything it is given', () => {
    expect(readViewBox('0 0 10 20')).toEqual([0, 0, 10, 20])
    expect(readViewBox('1,2,3,4')).toEqual([1, 2, 3, 4])
    for (const bad of [undefined, '', '0 0 0 10', 'a b c d', '0 0 -5 5'])
      expect(readViewBox(bad)).toEqual([0, 0, 24, 24])
    for (const bad of [0, -4, Number.NaN]) expect(gapFor(300, bad, 2)).toBeGreaterThanOrEqual(3.5)
  })
})

const shapes: DotMorphShape[] = [
  { text: 'good bread' },
  { path: 'M0 0h24v24H0z', label: 'A loaf' },
  { points: () => [{ x: 1, y: 1 }], label: 'One dot' },
]

describe('DotMorph', () => {
  it('is the text of the first shape in the HTML of a server', () => {
    const html = renderToString(<DotMorph shapes={shapes} every={3} />)
    expect(html).toContain('>good bread</span>')
    expect(html).not.toContain('dz-hidden')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('<canvas')
  })

  it('has the words of the shape it shows, and keeps them in sight where nothing can be drawn', () => {
    const { rerender } = render(<DotMorph shapes={shapes} index={1} className="mine" />)
    expect(screen.getByText('A loaf').className).toBe('dz-dot-morph-words')
    rerender(<DotMorph shapes={shapes} index={2} />)
    expect(screen.getByText('One dot')).toBeTruthy()
    expect(screen.queryByText('A loaf')).toBeNull()
  })

  it('takes any index and any list', () => {
    const { rerender, container } = render(<DotMorph shapes={shapes} index={99} />)
    expect(screen.getByText('One dot')).toBeTruthy()
    for (const index of [-1, Number.NaN, 0.4]) {
      rerender(<DotMorph shapes={shapes} index={index} />)
      expect(screen.getByText('good bread')).toBeTruthy()
    }
    rerender(<DotMorph shapes={[]} />)
    expect(container.textContent).toBe('')
  })

  describe('going on by itself', () => {
    beforeEach(() => {
      vi.useFakeTimers()
    })

    it('shows the next shape again and again, and does not announce it', async () => {
      const onIndexChange = vi.fn()
      render(<DotMorph shapes={shapes} every={2} onIndexChange={onIndexChange} />)
      expect(screen.getByText('good bread').getAttribute('aria-live')).toBe('off')
      for (let i = 0; i < 3; i++) await pass(2.05)
      expect(onIndexChange.mock.calls).toEqual([[1], [2], [0]])
    })

    it('leaves the index to a page that keeps it, and asks again', async () => {
      const onIndexChange = vi.fn()
      render(<DotMorph shapes={shapes} index={0} every={2} onIndexChange={onIndexChange} />)
      await pass(4.1)
      expect(onIndexChange.mock.calls).toEqual([[1], [1]])
      expect(screen.getByText('good bread')).toBeTruthy()
    })

    it('waits while someone points at it, and in a hidden tab', async () => {
      const { container } = render(<DotMorph shapes={shapes} every={2} />)
      const box = container.firstElementChild ?? document.body
      fireEvent.pointerEnter(box)
      await pass(5)
      expect(screen.getByText('good bread')).toBeTruthy()
      fireEvent.pointerLeave(box)
      const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
      fireEvent(document, new Event('visibilitychange'))
      await pass(5)
      expect(screen.getByText('good bread')).toBeTruthy()
      hidden.mockReturnValue(false)
      fireEvent(document, new Event('visibilitychange'))
      await pass(2.1)
      expect(screen.getByText('A loaf')).toBeTruthy()
    })

    it.each(['calm', 'off'] as const)('stays with one shape in %s motion', async (motion) => {
      render(
        <Dotzy motion={motion}>
          <DotMorph shapes={shapes} every={2} />
        </Dotzy>,
      )
      expect(screen.queryByRole('button')).toBeNull()
      await pass(5)
      expect(screen.getByText('good bread')).toBeTruthy()
    })

    it('does not go on for a time that is none', async () => {
      for (const every of [0, -1, Number.NaN]) {
        const { unmount } = render(<DotMorph shapes={shapes} every={every} />)
        await pass(3)
        expect(screen.getByText('good bread')).toBeTruthy()
        unmount()
      }
    })
  })

  it('can be stopped and started with a button, and waits while that has the focus', async () => {
    const user = userEvent.setup()
    render(<DotMorph shapes={shapes} every={1.5} />)
    await user.tab()
    const stopIt = screen.getByRole('button', { name: 'Stop the changing shapes' })
    expect(document.activeElement).toBe(stopIt)
    await act(() => new Promise((done) => setTimeout(done, 1700)))
    expect(screen.getByText('good bread')).toBeTruthy()
    await user.keyboard('{Enter}')
    const start = screen.getByRole('button', { name: 'Let the shapes change' })
    expect(screen.getByText('good bread').getAttribute('aria-live')).toBe('polite')
    // Pressed to go on, so it goes on although the focus is still there.
    await user.keyboard('{Enter}')
    expect(start.isConnected).toBe(true)
    await act(() => new Promise((done) => setTimeout(done, 1700)))
    expect(screen.getByText('A loaf')).toBeTruthy()
  })
})

describe('the drawing', () => {
  it('takes the place of the words on a page that came from a server', async () => {
    vi.useFakeTimers()
    const read = fakeCanvases()
    sizeOf(300, 120)
    const page = <DotMorph shapes={shapes} />
    const home = document.body.appendChild(document.createElement('div'))
    home.innerHTML = renderToString(page)
    let leave = () => {}
    act(() => {
      const root = hydrateRoot(home, page)
      leave = () => root.unmount()
    })
    await pass(1)
    const ink = read(home.querySelector('canvas'), 30).reduce((sum, dot) => sum + dot.ink, 0)
    expect(ink).toBeGreaterThan(5)
    expect(screen.getByText('good bread').className).toContain('dz-hidden')
    act(leave)
    home.remove()
  })

  it.each([
    ['a name that has to be broken', 'Congratulations, Wilhelmina-Alexandrina', true],
    ['a word without an end', 'a'.repeat(240), false],
    ['more than dots can write', 'a word or two '.repeat(20), false],
  ])('shows the real words when dots cannot: %s', async (_, text, inDots) => {
    vi.useFakeTimers()
    const read = fakeCanvases()
    fakeLetters()
    sizeOf(320, 240)
    const { container, rerender } = render(<DotMorph shapes={[{ text }]} />)
    await pass(1)
    const ink = () =>
      read(container.querySelector('canvas'), 32).reduce((sum, dot) => sum + dot.ink, 0)
    const words = screen.getByText(text.trim())
    expect(words.className.includes('dz-hidden')).toBe(inDots)
    if (inDots) expect(ink()).toBeGreaterThan(5)
    else expect(ink()).toBe(0)
    rerender(<DotMorph shapes={[{ text: 'Hi' }]} />)
    await pass(1)
    expect(screen.getByText('Hi').className).toContain('dz-hidden')
    expect(ink()).toBeGreaterThan(5)
  })

  it('hides the words once there are dots, and tells the stage of a press and the pointer', () => {
    fakeCanvases()
    sizeOf(300, 120)
    const press = vi.spyOn(MorphStage.prototype, 'press')
    const point = vi.spyOn(MorphStage.prototype, 'point')
    const { container } = render(<DotMorph shapes={[shapes[2] ?? { text: '' }]} />)
    expect(screen.getByText('One dot').className).toContain('dz-hidden')
    const box = container.firstElementChild ?? document.body
    fireEvent.pointerMove(box, { clientX: 5, clientY: 6 })
    expect(point).toHaveBeenLastCalledWith({ x: 5, y: 6 })
    fireEvent.pointerDown(box, { clientX: 7, clientY: 8 })
    expect(press).toHaveBeenLastCalledWith({ x: 7, y: 8 })
    fireEvent.pointerLeave(box)
    expect(point).toHaveBeenLastCalledWith(null)
  })

  it('survives a function that throws, that gives nonsense, or that never ends', async () => {
    vi.useFakeTimers()
    fakeCanvases()
    sizeOf(300, 120)
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const report = vi.fn()
    vi.stubGlobal('reportError', report)
    const bad: DotMorphShape['label'][] = []
    const all: DotMorphShape[] = [
      {
        points: () => {
          throw new Error('no')
        },
        label: 'It threw',
      },
      { points: () => [{ x: Number.NaN, y: 1 }], label: 'Not a number' },
      {
        *points() {
          for (;;) yield { x: 1, y: 1 }
        },
        label: 'Without end',
      },
    ]
    for (const shape of all) {
      const { unmount } = render(<DotMorph shapes={[shape]} />)
      await pass(0.3)
      if (!screen.queryByText(shape.label ?? '')) bad.push(shape.label)
      unmount()
    }
    expect(bad).toEqual([])
    expect(report).not.toHaveBeenCalled()
  })
})

it('is right before scripts on a light page as on a dark one', () => {
  const make = () => {
    let dark = false
    return {
      tones: ['ink'] as const,
      fit: (_width: number, _height: number, onDark: boolean) => {
        dark = onDark
      },
      step: () => false,
      draw: (pen: Pen) => {
        pen.dot(10, 10, 2, 1, 0)
        pen.dot(dark ? 20 : 30, 20, 2, dark ? 1 : 0.5, 0)
      },
    }
  }
  const html = renderToString(<StillPicture make={make} width={40} height={40} />)
  expect(html).toContain('light-dark(transparent, var(--dz-ink))')
  expect(html).toContain('light-dark(var(--dz-ink), transparent)')
})
