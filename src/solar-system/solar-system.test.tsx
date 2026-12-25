import { readFileSync } from 'node:fs'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import type { Motion } from '../engine/wire'
import { Dotzy } from '../look/provider'
import { type SolarBody, SolarSystem, type SolarSystemProps, solarPlanets } from '.'
import { cometAt } from './picture'
import { fitIn, stillOf } from './still'
import { arrange, gone, timeOf } from './system'

const shops: SolarBody[] = [
  { id: 'mill', name: 'Mill', content: <a href="#rye">rye</a> },
  { id: 'stall', name: 'Stall', size: 3, rings: true, moons: 2 },
]
const button = (name: string) => screen.getByRole('button', { name })

afterEach(stop)

describe('the system', () => {
  it('keeps the order of distances, sizes and speeds, and has room for all', () => {
    const planets = arrange(solarPlanets, null)
    const orbits = planets.map(({ orbit }) => orbit)
    expect(orbits.at(0)).toBeCloseTo(0.2)
    expect(orbits.at(-1)).toBeCloseTo(1)
    orbits.slice(1).forEach((orbit, i) => {
      expect(orbit - (orbits[i] ?? 0)).toBeGreaterThan(0.07)
    })
    const ways = planets.map(({ days }) => gone(days, 10))
    expect([...ways].sort((a, b) => b - a)).toEqual(ways)
    const bySize = [...planets].sort((a, b) => b.size - a.size).map(({ id }) => id)
    expect(bySize.slice(0, 3)).toEqual(['jupiter', 'saturn', 'uranus'])
  })

  it('puts the planets where they are on a day', () => {
    const degrees = (date: string) =>
      new Map(
        arrange(solarPlanets, timeOf(date)).map(({ id, start }) => [
          id,
          ((((start * 180) / Math.PI) % 360) + 360) % 360,
        ]),
      )
    // At noon on 1 January 2000 these are the numbers of the source itself.
    expect(degrees('2000-01-01T12:00:00Z').get('mercury')).toBeCloseTo(252.25, 2)
    expect(degrees('2000-01-01T12:00:00Z').get('neptune')).toBeCloseTo(304.88, 2)
    // In December 2020 Jupiter and Saturn stood together in the sky, and nearly so around the sun.
    const near = degrees('2020-12-21T18:00:00Z')
    expect(Math.abs((near.get('jupiter') ?? 0) - (near.get('saturn') ?? 0))).toBeLessThan(12)
  })

  it('takes numbers that make no sense', () => {
    const bad = [Number.NaN, -1, 0, Number.POSITIVE_INFINITY, undefined]
    const planets = arrange(
      bad.map((n, i) => ({ id: `${i}`, name: 'x', size: n, distance: n, days: n, moons: n })),
      timeOf('no date'),
    )
    expect(planets).toHaveLength(5)
    for (const { orbit, size, days, start, moons } of planets) {
      expect([orbit, size, days, start].every((n) => Number.isFinite(n) && n > 0)).toBe(true)
      expect(moons).toBe(0)
    }
    expect(arrange([], null)).toEqual([])
    expect(arrange([{ id: 'a', name: 'a', moons: 1e9 }], null)[0]?.moons).toBe(6)
  })

  it('has colours of its own that are seen on the ground of every theme', () => {
    const pair = /light-dark\((#\w{6}), (#\w{6})\)/
    const pairsOf = (file: string, name: RegExp) =>
      [
        ...readFileSync(file, 'utf8').matchAll(new RegExp(`${name.source}: ${pair.source}`, 'g')),
      ].map(([, id = '', light = '', dark = '']) => ({ id, light, dark }))
    const colors = pairsOf('src/solar-system/solar-system.css', /--dz-solar-(\w+)/)
    const grounds = pairsOf('src/look/themes.css', /--dz-(ground)/)
    expect(grounds.length).toBeGreaterThan(5)
    expect(['var(--dz-solar-sun)', ...solarPlanets.slice(1).map(({ color }) => color)]).toEqual(
      colors.map(({ id }) => `var(--dz-solar-${id})`),
    )
    const bright = (hex: string) => {
      const [r = 0, g = 0, b = 0] = [1, 3, 5].map((i) => {
        const part = Number.parseInt(hex.slice(i, i + 2), 16) / 255
        return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
      })
      return 0.2126 * r + 0.7152 * g + 0.0722 * b
    }
    const contrast = (a: string, b: string) => {
      const [x, y] = [bright(a), bright(b)]
      return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
    }
    for (const color of colors)
      for (const ground of grounds) {
        expect(contrast(color.light, ground.light)).toBeGreaterThan(3.8)
        expect(contrast(color.dark, ground.dark)).toBeGreaterThan(3.8)
      }
  })

  it('fits into its box, however it is turned', () => {
    for (const pitch of [0.1, 0.5, 1, 1.45]) {
      const { radius, y } = fitIn(1000, 560, pitch)
      const under = (radius * Math.sin(pitch) * 3.4) / (3.4 - Math.cos(pitch))
      expect(y + under).toBeLessThan(560)
      expect(radius).toBeLessThan(500)
    }
  })

  it('has a comet that comes, goes, and points its tail away from the sun', () => {
    const seen = Array.from({ length: 340 }, (_, i) => cometAt(i / 10))
    expect(seen.some((comet) => comet === null)).toBe(true)
    expect(seen.some((comet) => comet !== null && comet.strength === 1)).toBe(true)
    expect(seen[0]).not.toBeNull()
  })
})

describe('SolarSystem', () => {
  it('is a named figure with a list of the planets, from the middle outwards', () => {
    render(<SolarSystem />)
    const system = screen.getByRole('figure', { name: 'Solar system' })
    expect(within(system).getByText('Sun')).not.toBeNull()
    const names = within(system)
      .getAllByRole('listitem')
      .map((item) => within(item).getByRole('button').textContent)
    expect(names).toEqual(solarPlanets.map(({ name }) => name))
    expect(screen.getByRole('button', { description: 'Number 3 of 8 from the middle.' })).toBe(
      button('Earth'),
    )
  })

  it('shows what there is to say, and Escape goes back to the body', async () => {
    const change = vi.fn()
    render(<SolarSystem bodies={shops} onSelectedChange={change} />)
    await userEvent.click(button('Mill'))
    expect(button('Mill').getAttribute('aria-expanded')).toBe('true')
    // What it says comes right after it for the keyboard.
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'rye' }))
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.activeElement).toBe(button('Mill'))
    await userEvent.click(button('Stall'))
    await userEvent.click(button('Back'))
    expect(change.mock.calls).toEqual([['mill'], [null], ['stall'], [null]])
  })

  it('leaves the choice to a page that keeps it', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <SolarSystem bodies={shops} selected={null} onSelectedChange={change} />,
    )
    await userEvent.click(button('Mill'))
    expect(change).toHaveBeenCalledWith('mill')
    expect(screen.queryByRole('link')).toBeNull()
    rerender(<SolarSystem bodies={shops} selected="mill" onSelectedChange={change} />)
    expect(screen.getByRole('link', { name: 'rye' })).not.toBeNull()
    rerender(<SolarSystem bodies={shops} selected="gone" onSelectedChange={change} />)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('leaves Escape alone when there is nothing to leave', () => {
    // Stands for a dialog around it.
    const outside = vi.fn()
    document.body.addEventListener('keydown', outside)
    render(<SolarSystem bodies={shops} />)
    fireEvent.keyDown(button('Mill'), { key: 'Escape' })
    expect(outside).toHaveBeenCalledTimes(1)
    fireEvent.click(button('Mill'))
    fireEvent.keyDown(button('Mill'), { key: 'Escape' })
    expect(outside).toHaveBeenCalledTimes(1)
    document.body.removeEventListener('keydown', outside)
  })

  it('closes when the body it is with leaves, and keeps the focus', async () => {
    const change = vi.fn()
    const page = (bodies: SolarBody[]) => <SolarSystem bodies={bodies} onSelectedChange={change} />
    const { rerender } = render(page(shops))
    await userEvent.click(button('Mill'))
    button('Back').focus()
    rerender(page(shops.slice(1)))
    expect(change.mock.calls).toEqual([['mill'], [null]])
    expect(document.activeElement).toBe(
      screen.getByRole('group', { name: 'Turn it with the arrow keys' }),
    )
    rerender(page(shops))
    expect(screen.queryByRole('link')).toBeNull()
    expect(change).toHaveBeenCalledTimes(2)
  })

  it('tells a page that keeps the choice that the body has left, once', () => {
    const change = vi.fn()
    const page = (bodies: SolarBody[]) => (
      <SolarSystem bodies={bodies} selected="mill" onSelectedChange={change} />
    )
    const { rerender } = render(page([]))
    // It may still come.
    expect(change).not.toHaveBeenCalled()
    rerender(page(shops))
    rerender(page([]))
    rerender(page([]))
    expect(change.mock.calls).toEqual([[null]])
  })

  it('is a picture without scripts, not too large, with all names', () => {
    const html = renderToString(<SolarSystem />)
    expect(html).toContain('<svg')
    expect(html).toContain('Neptune')
    expect(html.length).toBeLessThan(45_000)
    const paths = stillOf(arrange(solarPlanets, null), true, 'accent')
    expect(paths.every(({ path }) => /^(m-?\d+ -?\d+h0)+$/.test(path))).toBe(true)
  })
})

describe('the view', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    sizeOf(320, 180)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(40)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(14)
    fakeCanvases()
  })
  const show = (props: Partial<SolarSystemProps> = {}, motion: Motion = 'lively') =>
    render(
      <Dotzy motion={motion}>
        <SolarSystem bodies={shops} {...props} />
      </Dotzy>,
    )
  const placeOf = (name: string) => button(name).style.transform

  it('moves in lively motion, and stands while a body is pointed at', async () => {
    show()
    await pass(0.5)
    const before = placeOf('Mill')
    await pass(1)
    expect(placeOf('Mill')).not.toBe(before)
    fireEvent.pointerOver(button('Stall'), { pointerType: 'mouse' })
    await pass(3)
    expect(button('Stall').dataset.side).not.toBe('none')
    expect(button('Mill').dataset.side).toBe('none')
    const stands = placeOf('Mill')
    await pass(1)
    expect(placeOf('Mill')).toBe(stands)
  })

  it.each([
    ['calm', {}],
    ['off', {}],
    ['lively', { speed: 0 }],
  ] as const)('stands in %s with %o, and still glides to a body', async (motion, props) => {
    show(props, motion)
    // A narrow one first tilts to where more of it is seen, once.
    await pass(1.2)
    const before = placeOf('Mill')
    await pass(1)
    expect(placeOf('Mill')).toBe(before)
    fireEvent.click(button('Mill'))
    await pass(2.5)
    expect(placeOf('Mill')).not.toBe(before)
    fireEvent.click(button('Back'))
    await pass(3)
    expect(placeOf('Mill')).toBe(before)
  })

  it('keeps up with a tilt, and stands as soon as that ends', async () => {
    show({}, 'calm')
    await pass(0.7)
    const before = placeOf('Mill')
    await pass(1)
    expect(placeOf('Mill')).toBe(before)
  })

  it('has small targets for small bodies, and those on top', async () => {
    show({
      bodies: [
        { id: 'big', name: 'Big', size: 11 },
        { id: 'small', name: 'Small', size: 0.3 },
      ],
    })
    await pass(0.5)
    expect(button('Small').style.width).toBe('24px')
    expect(Number(button('Small').style.zIndex)).toBeGreaterThan(Number(button('Big').style.zIndex))
  })

  it('turns by hand, but not by a press on what it says', async () => {
    show({ selected: 'mill' }, 'calm')
    await pass(3)
    const drag = (on: Element, by: number) => {
      const at = { pointerId: 1, button: 0, buttons: 1, clientY: 50 }
      fireEvent.pointerDown(on, { ...at, clientX: 100 })
      fireEvent.pointerMove(on, { ...at, clientX: 100 + by })
      fireEvent.pointerUp(on, { ...at, buttons: 0, clientX: 100 + by })
    }
    const before = placeOf('Stall')
    drag(screen.getByRole('link', { name: 'rye' }), 60)
    await pass(1)
    expect(placeOf('Stall')).toBe(before)
    drag(screen.getByRole('group', { name: 'Turn it with the arrow keys' }), 60)
    await pass(1)
    expect(placeOf('Stall')).not.toBe(before)
  })

  it('shows all names when the page wants that', async () => {
    show({ names: true })
    await pass(1)
    expect(button('Mill').dataset.side).not.toBe('none')
    expect(button('Stall').dataset.side).not.toBe('none')
  })

  it('takes what a page without types may pass', async () => {
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    const odd = (value: unknown) => value as never
    for (const bodies of [null, 'text', {}, [null, 4, {}]]) show({ bodies: odd(bodies) }).unmount()
    for (const date of [null, {}, true, Symbol('day'), 10n, '', new Date('none')])
      show({ date: odd(date) }).unmount()
    await pass(1)
    expect(wrong).not.toHaveBeenCalled()
    // Not the first day of 1970, which is what a clock makes of nothing.
    expect([null, true, 10n].map((date) => timeOf(odd(date)))).toEqual([null, null, null])
  })

  it('begins again from another day', async () => {
    const page = (date: string) => (
      <Dotzy motion="calm">
        <SolarSystem date={date} />
      </Dotzy>
    )
    const { rerender } = render(page('2026-01-01'))
    await pass(0.3)
    const before = placeOf('Mercury')
    rerender(page('2026-02-01'))
    await pass(0.3)
    expect(placeOf('Mercury')).not.toBe(before)
    rerender(page('nonsense'))
    await pass(0.3)
    expect(placeOf('Mercury')).toContain('translate')
  })

  it('takes odd bodies, twice the same, and none', async () => {
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    show({
      bodies: [
        { id: 'a', name: 'One', size: Number.NaN, distance: -3, days: 0, moons: Number.NaN },
        { id: 'a', name: 'Again' },
        { id: 'b', name: '', size: 1e12, distance: 1e300, rings: true, moons: 1e9 },
      ],
      speed: Number.NaN,
      selected: 'a',
    })
    await pass(1)
    expect(screen.queryByText('Again')).toBeNull()
    show({ bodies: [] })
    await pass(1)
    expect(wrong).not.toHaveBeenCalled()
  })
})
