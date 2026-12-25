import { readFileSync } from 'node:fs'
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import type { LatLon } from '../dot-map/geography'
import type { Motion } from '../engine/wire'
import { Dotzy } from '../look/provider'
import { DotGlobe, type DotGlobePlace, type DotGlobeProps } from '.'
import { type Name, settle } from './names'
import { arch, ball, clear, Eye, facing, toVector, type Vector, visible } from './sphere'
import { highest, RADIUS } from './stage'
import { shortWay, Turn, turnByHand, turnByKey } from './turn'

const places: DotGlobePlace[] = [
  { id: 'osa', label: 'Osaka', at: [34.7, 135.5], signal: 'live' },
  { id: 'lis', label: 'Lisbon', at: [38.7, -9.1] },
  { id: 'nbo', label: 'Nairobi', at: [-1.3, 36.8], disabled: true },
]

afterEach(stop)

function at(place: LatLon): Vector {
  const found = toVector(place)
  if (!found) throw new Error('This is no place.')
  return found
}

describe('the ball', () => {
  it('has its dots evenly over it', () => {
    const dots = ball(2000)
    const upper = Array.from({ length: 2000 }, (_, i) => dots[i * 3 + 1] ?? 0)
    // As much of a ball is above half its height as a quarter of it.
    expect(upper.filter((y) => y > 0.5).length / 2000).toBeCloseTo(0.25, 2)
    for (let i = 0; i < 6000; i += 3)
      expect(Math.hypot(dots[i] ?? 0, dots[i + 1] ?? 0, dots[i + 2] ?? 0)).toBeCloseTo(1, 5)
  })

  it('shows the place it faces in the middle, with north on top and east on the right', () => {
    const lisbon = at([38.7, -9.1])
    const eye = new Eye()
    const { yaw, pitch } = facing(lisbon)
    eye.look(yaw, pitch)
    expect(eye.see(lisbon)).toEqual([expect.closeTo(0), expect.closeTo(0), expect.closeTo(1)])
    expect(eye.see(at([50, -9.1]))[1]).toBeGreaterThan(0.1)
    expect(eye.see(at([38.7, 5]))[0]).toBeGreaterThan(0.1)
  })

  it('has no place for numbers that are none', () => {
    expect(toVector([Number.NaN, 4])).toBeNull()
    expect(toVector([4, Number.POSITIVE_INFINITY])).toBeNull()
    expect(toVector([900, 0])?.[1]).toBe(1)
  })
})

describe('the way between two places', () => {
  it.each([
    ['near', [10, 10], [12, 14]],
    ['far', [51, 0], [-33, 151]],
    ['right across', [0, 0], [0, 180]],
    ['pole to pole', [90, 0], [-90, 0]],
  ] as const)('goes over the ground: %s', (_, from, to) => {
    const [a, b] = [at(from), at(to)]
    const way = arch(a, b)
    const heights = way.map((point) => Math.hypot(...point))
    expect(Math.max(...heights)).toBe(heights[28])
    expect(heights.every((high) => high > 0.999 && high < 1.3)).toBe(true)
    expect(way.at(-1)).toEqual(b.map((n) => expect.closeTo(n, 5)))
  })

  it.each([200, 360, 640])('stays in a box of %i pixels, however long it is', (width) => {
    const radius = width * RADIUS
    const pairs: [LatLon, LatLon][] = [
      [
        [0, -80],
        [0, 80],
      ],
      [
        [51, 0],
        [-33, 151],
      ],
      [
        [0, 0],
        [0, 180],
      ],
    ]
    for (const [from, to] of pairs)
      for (const point of arch(at(from), at(to), highest(width)))
        expect(Math.hypot(...point) * radius).toBeLessThanOrEqual(width / 2 - 10)
    // Still an arc, and no line on the ground.
    expect(highest(width)).toBeGreaterThan(0.06)
  })

  it('is seen as far as the edge, and again where it comes up behind it', () => {
    const over = arch([0, 0, 1], [0.5, 0, -Math.sqrt(0.75)])
    const [part, ...others] = visible(over, 100)
    expect(others).toEqual([])
    const [x = 0, y = 0] = part?.at(-1) ?? []
    // The last point is exactly where it goes behind the ball.
    expect(Math.hypot(x, y)).toBeCloseTo(100, 0)
    expect(visible(arch([0.1, 0, -1], [-0.1, 0, -1]), 100)).toEqual([])
    expect(clear([0, 1.2, -0.5])).toBeGreaterThan(0)
  })
})

describe('Turn', () => {
  it('takes the short way, and arrives', () => {
    expect(shortWay(3, -3)).toBeCloseTo(Math.PI * 2 - 6)
    const turn = new Turn(3, 0, [-1, 1])
    turn.to(-3, 0.5)
    expect(turn.step(0.1, 'lively')).toBe(true)
    expect(turn.yaw).toBeGreaterThan(3)
    for (let i = 0; i < 60; i++) turn.step(0.05, 'lively')
    expect(turn.yaw).toBeCloseTo(Math.PI * 2 - 3)
    expect(turn.pitch).toBeCloseTo(0.5)
    expect(turn.step(0.1, 'lively')).toBe(false)
  })

  it('swings out when it is let go, and rests', () => {
    const turn = new Turn(0, 0, [-1, 1])
    turn.hold()
    turn.release(2, 0)
    turn.step(0.1, 'lively')
    expect(turn.yaw).toBeCloseTo(0.2)
    let steps = 0
    while (turn.step(0.05, 'lively') && steps < 500) steps++
    expect(steps).toBeLessThan(200)
    turn.release(2, 0)
    expect(turn.step(0.1, 'off')).toBe(false)
  })

  it('leaves keys with Alt, Ctrl and Cmd to the browser', () => {
    const turn = new Turn(0, 0, [-1, 1])
    const key = { key: 'ArrowRight', altKey: false, ctrlKey: false, metaKey: false }
    expect(turnByKey(turn, { ...key, altKey: true })).toBe(false)
    expect(turnByKey(turn, { ...key, key: 'a' })).toBe(false)
    expect(turnByKey(turn, key)).toBe(true)
    expect(turn.goal.yaw).toBeGreaterThan(0)
  })
})

describe('turnByHand', () => {
  const setup = (mine?: (target: EventTarget | null) => boolean) => {
    const element = document.createElement('div')
    const turn = new Turn(0, 0, [-1, 1])
    const end = turnByHand(element, turn, { radius: () => 100, changed: () => {}, mine })
    const at = (pointerId: number, clientX: number, clientY: number, buttons = 1) => ({
      pointerId,
      clientX,
      clientY,
      buttons,
      button: 0,
    })
    return { element, turn, end, at }
  }

  it('lets go when the button was released somewhere else', () => {
    const { element, turn, at } = setup()
    fireEvent.pointerDown(element, at(1, 0, 0))
    fireEvent.pointerMove(element, at(1, 3, 0))
    // Too short for a drag, so nobody told that the button went up outside.
    fireEvent.pointerMove(element, at(1, 60, 0, 0))
    expect(turn.held).toBe(false)
    fireEvent.pointerMove(element, at(1, 90, 0))
    expect(turn.yaw).toBe(0)
  })

  it('begins again with a new press', () => {
    const { element, turn, at } = setup()
    fireEvent.pointerDown(element, at(1, 0, 0))
    fireEvent.pointerDown(element, at(2, 50, 0))
    fireEvent.pointerMove(element, at(1, 40, 0))
    expect(turn.yaw).toBe(0)
    fireEvent.pointerMove(element, at(2, 70, 0))
    expect(turn.yaw).toBeCloseTo(-0.2)
    fireEvent.pointerUp(element, at(2, 70, 0, 0))
    expect(turn.held).toBe(false)
    expect(element.dataset.turning).toBeUndefined()
  })

  it('goes back when the browser takes a finger to scroll', () => {
    const { element, turn, at } = setup()
    turn.to(0.5, 0.3)
    fireEvent.pointerDown(element, at(1, 0, 0))
    fireEvent.pointerMove(element, at(1, 2, 14))
    expect(turn.pitch).toBeCloseTo(0.14)
    fireEvent.pointerCancel(element, at(1, 2, 14, 0))
    for (let i = 0; i < 40; i++) turn.step(0.05, 'lively')
    // To where it was going before the finger came.
    expect([turn.yaw, turn.pitch]).toEqual([expect.closeTo(0.5), expect.closeTo(0.3)])
  })
})

describe('settle', () => {
  const room = { width: 400, height: 400, wires: () => [], dt: 0.1 }
  const name = (x: number, y: number, side: Name['side'] = null): Name => ({
    x,
    y,
    front: true,
    width: 60,
    height: 20,
    away: 10,
    side,
    rests: 0,
    fading: null,
  })

  it('puts no name over another one or over a place', () => {
    const names = [name(200, 200), name(215, 204), name(230, 200)]
    settle(names, room)
    expect(new Set(names.map(({ side }) => side)).size).toBeGreaterThan(1)
  })

  it('keeps the room of a name that fades until that is gone', () => {
    const leaving = name(200, 200, 'right')
    const coming = { ...name(200, 206), front: false }
    settle([leaving, coming], room)
    leaving.front = false
    coming.front = true
    settle([leaving, coming], room)
    expect(leaving.side).toBeNull()
    expect(leaving.fading?.side).toBe('right')
    expect(coming.side).not.toBe('right')
    for (let i = 0; i < 4; i++) settle([leaving], room)
    expect(leaving.fading).toBeNull()
  })

  it('takes a name away at once when another one or a place comes over it', () => {
    const [first, second] = [name(100, 200, 'right'), name(200, 200, 'left')]
    settle([first, second], room)
    expect(first.side).toBe('right')
    expect([second.side, second.fading]).toEqual([null, null])
  })

  it('keeps a side while there is room, then waits before it takes another', () => {
    const moving = name(300, 200, 'right')
    settle([moving], room)
    expect(moving.side).toBe('right')
    moving.x = 345
    settle([moving], room)
    expect(moving.side).toBeNull()
    for (let i = 0; i < 6; i++) settle([moving], room)
    expect(moving.side).not.toBeNull()
    expect(moving.side).not.toBe('right')
  })
})

describe('DotGlobe', () => {
  it('is a named figure with a list of places, and says what the wires show', () => {
    render(
      <DotGlobe
        label="Offices"
        places={places}
        routes={[
          { from: 'osa', to: 'lis', signal: 'failed' },
          { from: 'osa', to: 'lis' },
        ]}
      />,
    )
    const globe = screen.getByRole('figure', { name: 'Offices' })
    expect(
      within(globe)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      'Osaka Is working. Connected to Lisbon (failed).',
      'Lisbon Connected to Osaka (failed).',
      'Nairobi',
    ])
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('makes places buttons that report their id', async () => {
    const press = vi.fn()
    render(<DotGlobe label="Offices" places={places} focus="lis" onPlacePress={press} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('group', { name: 'Turn it with the arrow keys' }),
    )
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Lisbon', current: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Nairobi' }))
    expect(press.mock.calls).toEqual([['osa'], ['lis']])
  })

  it('warns about a route it cannot draw', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(<DotGlobe label="Offices" places={places} routes={[{ from: 'osa', to: 'x' }]} />)
    expect(warn.mock.calls.map(([text]) => text)).toEqual([expect.stringContaining('places`: x')])
  })

  it('hides a name in one way, so that it does not flash from one to the other', () => {
    const css = readFileSync('src/dot-globe/dot-globe.css', 'utf8')
    const hidden = [
      ...css.matchAll(
        /\[data-side="(?:behind|crowded)"\][^{}]*name[^{}:]*(?::not[^{]*)?\{([^}]*)\}/g,
      ),
    ]
      .map(([, rules = '']) => rules)
      .filter((rules) => !rules.includes('background'))
    expect(hidden).toHaveLength(2)
    for (const rules of hidden) expect(rules).toContain('opacity: 0')
  })

  it('keeps its place and lists its places without scripts', () => {
    const html = renderToString(<DotGlobe label="Offices" places={places} />)
    expect(html).toContain('Osaka')
    expect(html).not.toContain('data-placed')
  })
})

describe('the world', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Small, because a world has thousands of dots.
    sizeOf(200)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(28)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(14)
    fakeCanvases()
  })
  const show = (props: Partial<DotGlobeProps> = {}, motion: Motion = 'lively') => {
    const page = (more: Partial<DotGlobeProps>) => (
      <Dotzy motion={motion}>
        <DotGlobe label="Offices" places={places} {...more} />
      </Dotzy>
    )
    const { rerender } = render(page(props))
    return { change: (more: Partial<DotGlobeProps>) => rerender(page({ ...props, ...more })) }
  }
  const item = (name: string) => {
    const found = screen.getByText(name).closest('li')
    if (!found) throw new Error(`${name} is not in the list`)
    return found
  }
  const sideOf = (name: string) => item(name).dataset.side
  const placeOf = (name: string) => item(name).style.transform
  const view = () => screen.getByRole('group', { name: 'Turn it with the arrow keys' })

  it('turns by itself when it is lively, and not in calm', async () => {
    show()
    await pass(1)
    const before = placeOf('Nairobi')
    await pass(2)
    expect(placeOf('Nairobi')).not.toBe(before)
  })

  it.each([
    ['calm', {}],
    ['off', {}],
    ['lively', { turning: false }],
    ['lively', { focus: 'nbo' }],
  ] as const)('stands in %s with %o', async (motion, props) => {
    show(props, motion)
    await pass(1)
    const before = placeOf('Nairobi')
    expect(before).toContain('translate')
    await pass(3)
    expect(placeOf('Nairobi')).toBe(before)
  })

  it('stands while a pointer is over it, and goes on after', async () => {
    show()
    await pass(1)
    fireEvent.pointerEnter(view(), { pointerType: 'mouse' })
    await pass(4)
    const before = placeOf('Nairobi')
    await pass(1)
    expect(placeOf('Nairobi')).toBe(before)
    fireEvent.pointerLeave(view())
    await pass(2)
    expect(placeOf('Nairobi')).not.toBe(before)
  })

  it('hides names behind the world, and turns to the one that the page asks for', async () => {
    const { change } = show({ focus: 'lis' })
    await pass(1)
    expect(sideOf('Lisbon')).toMatch(/right|left|above|below/)
    expect(sideOf('Osaka')).toBe('behind')
    change({ focus: 'osa' })
    await pass(4)
    expect(sideOf('Osaka')).toMatch(/right|left|above|below/)
    expect(sideOf('Lisbon')).toBe('behind')
  })

  it('turns at once when motion is off', async () => {
    const { change } = show({ focus: 'lis' }, 'off')
    await pass(0.2)
    change({ focus: 'osa' })
    await pass(0.1)
    expect(sideOf('Osaka')).not.toBe('behind')
  })

  it('turns by hand, and the end of a drag is no press', async () => {
    const press = vi.fn()
    show({ onPlacePress: press, focus: 'lis' })
    await pass(1)
    const before = placeOf('Lisbon')
    const lisbon = screen.getByRole('button', { name: 'Lisbon' })
    fireEvent.pointerDown(lisbon, { pointerId: 1, button: 0, clientX: 200, clientY: 200 })
    fireEvent.pointerMove(view(), { pointerId: 1, buttons: 1, clientX: 230, clientY: 200 })
    fireEvent.pointerUp(view(), { pointerId: 1, clientX: 230, clientY: 200 })
    fireEvent.click(lisbon, { detail: 1 })
    expect(press).not.toHaveBeenCalled()
    await pass(0.2)
    expect(placeOf('Lisbon')).not.toBe(before)
    // The next one is a press again.
    fireEvent.pointerDown(lisbon, { pointerId: 2, button: 0, clientX: 200, clientY: 200 })
    fireEvent.pointerUp(lisbon, { pointerId: 2, clientX: 200, clientY: 200 })
    fireEvent.click(lisbon, { detail: 1 })
    expect(press).toHaveBeenCalledTimes(1)
  })

  it('turns with the arrow keys', async () => {
    show({ turning: false })
    await pass(1)
    const before = placeOf('Nairobi')
    expect(fireEvent.keyDown(view(), { key: 'ArrowRight' })).toBe(false)
    await pass(2)
    expect(placeOf('Nairobi')).not.toBe(before)
    expect(fireEvent.keyDown(view(), { key: 'ArrowRight', metaKey: true })).toBe(true)
  })

  it('takes what a page without types may pass', async () => {
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    const odd = (value: unknown) => value as never
    const { change } = show({
      places: odd([{ id: 'a', label: 'Lost' }, { id: 'b', label: 'Half', at: [3] }, null]),
      routes: odd([{ from: 'a', to: 'b' }, null]),
    })
    await pass(0.5)
    expect(sideOf('Lost')).toBe('nowhere')
    expect(sideOf('Half')).toBe('nowhere')
    act(() => change({ places: odd(null), routes: odd(null) }))
    await pass(0.5)
    expect(wrong).not.toHaveBeenCalled()
  })

  it('takes places that make no sense, and none at all', async () => {
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    const { change } = show({
      places: [
        { id: 'a', label: 'Nowhere', at: [Number.NaN, 3] },
        { id: 'b', label: 'Beyond', at: [400, 9e9] },
        { id: 'b', label: 'Twice', at: [1, 1] },
        { id: 'c', label: 'Same', at: [90, 0] },
      ],
      routes: [
        { from: 'a', to: 'b' },
        { from: 'b', to: 'c' },
        { from: 'c', to: 'c' },
      ],
      focus: 'gone',
    })
    await pass(1)
    expect(sideOf('Nowhere')).toBe('nowhere')
    expect(screen.queryByText('Twice')).toBeNull()
    act(() => change({ places: [], routes: [] }))
    await pass(1)
    expect(wrong).not.toHaveBeenCalled()
  })
})
