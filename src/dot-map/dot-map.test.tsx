import { statSync } from 'node:fs'
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { fakeCanvases, pass, sizeOf, stop } from '../dot-board/canvas.test.helper'
import { DotMap, type DotMapPlace } from '.'
import { landAt, landUnder, project, WORLD } from './geography'
import { placeLabels } from './labels'
import { arc } from './stage'

const places: DotMapPlace[] = [
  { id: 'a', label: 'Osaka', at: [34.7, 135.5], signal: 'live' },
  { id: 'b', label: 'Lisbon', at: [38.7, -9.1] },
  { id: 'c', label: 'Nairobi', at: [-1.3, 36.8], disabled: true },
]

afterEach(stop)

describe('the land', () => {
  it.each([
    ['India', 21, 79],
    ['Sri Lanka', 7.6, 80.7],
    ['Japan', 36, 138.5],
    ['New Zealand', -43.5, 171],
    ['Great Britain', 52.5, -1.5],
    ['Alaska', 65, -155],
  ])('has %s', (_, lat, lon) => {
    expect(landAt(lat, lon)).toBeGreaterThan(0.5)
  })

  it.each([
    ['the Atlantic', 30, -40],
    ['the Bay of Bengal', 14, 88],
    ['the Caspian Sea', 41.5, 50.8],
    ['the date line', 0, 180],
    ['Antarctica', -85, 0],
  ])('has no land in %s', (_, lat, lon) => {
    expect(landAt(lat, lon)).toBe(0)
  })

  it('is small enough to ship', () => {
    expect(statSync('src/dot-map/land.ts').size).toBeLessThanOrEqual(4096)
  })

  it('has smaller dots at a coast', () => {
    const cover = landUnder(project(WORLD), 120, 60)
    expect(Math.max(...cover)).toBe(1)
    expect(cover.some((share) => share > 0.1 && share < 0.9)).toBe(true)
  })
})

describe('project', () => {
  it('goes to the map and back, also across the date line', () => {
    const map = project([-50, 160, 10, -120])
    expect(map.wide).toBe(80)
    const [x, y] = map.toMap([-36.8, 174.8])
    const [lat, lon] = map.toEarth(x, y)
    expect([lat, lon]).toEqual([expect.closeTo(-36.8), expect.closeTo(174.8)])
    expect(map.toMap([0, -160])[0]).toBeCloseTo(0.5)
  })

  it('puts north on top, and what lies just outside just outside', () => {
    const map = project([5, 66, 37, 99])
    expect(map.toMap([30, 80])[1]).toBeLessThan(map.toMap([10, 80])[1])
    expect(map.toMap([20, 60])[0]).toBeLessThan(0)
    expect(map.toMap([20, 105])[0]).toBeGreaterThan(1)
  })
})

describe('placeLabels', () => {
  const room = { width: 200, height: 100, away: 10, wires: [] }
  const name = { width: 60, height: 20 }

  it('moves a name to the other side at the edge or next to another place', () => {
    const found = placeLabels(
      [
        { x: 40, y: 50, ...name },
        { x: 190, y: 50, ...name },
        { x: 70, y: 50, ...name },
      ],
      room,
    )
    expect(found.map((label) => label?.side)).toEqual(['above', 'left', 'below'])
  })

  it('avoids the wires, and gives up where nothing is free', () => {
    const at = { x: 100, y: 50, ...name }
    expect(placeLabels([at], { ...room, wires: [[130, 50]] })[0]?.side).toBe('left')
    expect(placeLabels([{ ...at, width: 300 }], room)).toEqual([null])
  })
})

it('bends a route to the north, and not over the edge of the map', () => {
  const top = (path: readonly (readonly [number, number])[]) => Math.min(...path.map(([, y]) => y))
  expect(top(arc([0, 100], [200, 100]))).toBeLessThan(80)
  expect(top(arc([200, 100], [0, 100]))).toBeLessThan(80)
  expect(top(arc([0, 20], [400, 20]))).toBeGreaterThan(5)
})

describe('DotMap', () => {
  it('is a named figure with a list of places, and says what the wires show', () => {
    render(
      <DotMap
        label="Offices"
        places={places}
        routes={[{ from: 'a', to: 'b', signal: 'failed' }]}
      />,
    )
    const map = screen.getByRole('figure', { name: 'Offices' })
    expect(
      within(map)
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
    render(
      <DotMap
        label="Offices"
        places={places}
        routes={[{ from: 'a', to: 'b', signal: 'live' }]}
        selected="b"
        onPlacePress={press}
      />,
    )
    await userEvent.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', {
        name: 'Osaka',
        description: 'Is working. Connected to Lisbon (working).',
      }),
    )
    await userEvent.keyboard('{Enter}')
    await userEvent.click(screen.getByRole('button', { name: 'Lisbon', current: true }))
    await userEvent.click(screen.getByRole('button', { name: 'Nairobi' }))
    expect(press.mock.calls).toEqual([['a'], ['b']])
  })

  it('warns about a route it cannot draw', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const view = <DotMap label="Offices" places={places} routes={[{ from: 'a', to: 'x' }]} />
    const { rerender } = render(view)
    rerender(<DotMap label="Offices" places={[...places]} routes={[{ from: 'a', to: 'x' }]} />)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0]?.[0]).toContain('places`: x')
  })

  it('keeps its place and lists its places without scripts', () => {
    const html = renderToString(<DotMap label="Offices" places={places} />)
    expect(html).toContain('aspect-ratio')
    expect(html).toContain('Osaka')
  })

  it('takes what a page without types may pass', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    const press = vi.fn()
    const lost = [{ id: 'a', label: 'Lost' }, { id: 'b', label: 'Half', at: [3] }, null] as never
    const routes = [{ from: 'a', to: 'b' }, null] as never
    const { rerender } = render(
      <DotMap label="m" places={lost} routes={routes} onPlacePress={press} />,
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.queryByRole('button')).toBeNull()
    rerender(<DotMap label="m" places={null as never} routes={null as never} />)
    expect(screen.queryByRole('listitem')).toBeNull()
  })

  it('makes only what can be seen a button, and still says the rest', () => {
    render(
      <DotMap
        label="Offices"
        region={[5, 66, 37, 99]}
        places={[
          { id: 'in', label: 'Delhi', at: [28.6, 77.2] },
          { id: 'out', label: 'Lisbon', at: [38.7, -9.1], signal: 'failed' },
        ]}
        onPlacePress={() => {}}
      />,
    )
    expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Delhi'])
    expect(screen.getByText('Lisbon').closest('li')?.textContent).toBe('Lisbon Is failed.')
    expect(screen.getByText('Is failed.').hidden).toBe(false)
  })
})

describe('the drawing', () => {
  /** A map 800 pixels wide, which is 200 dots. */
  function setup() {
    vi.useFakeTimers()
    sizeOf(800)
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60)
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(24)
    const dots = fakeCanvases()
    const canvas = () => document.querySelector<HTMLCanvasElement>('.dz-dot-map-land canvas')
    return { canvas, read: () => dots(canvas(), 200).map(({ ink }) => ink) }
  }
  const map = project(WORLD)
  const dotOf = (at: DotMapPlace['at']) => {
    const [x, y] = map.toMap(at)
    return Math.floor(y * 200) * 200 + Math.floor(x * 200)
  }
  const nameOf = (label: string) => screen.getByText(label).closest('li')

  it('shows the land and a clear dot for every place', async () => {
    const { read } = setup()
    render(<DotMap label="Offices" places={places} />)
    await pass(3)
    const ink = read()
    const [sahara, atlantic, osaka] = [dotOf([22, 10]), dotOf([30, -40]), dotOf([34.7, 135.5])]
    expect(ink[atlantic]).toBe(0)
    expect(ink[sahara]).toBeGreaterThan(0.05)
    expect(ink[osaka]).toBeGreaterThan((ink[sahara] ?? 0) * 2)
    expect(ink[osaka + 1]).toBe(0)
  })

  it('draws the others when a place is nowhere', async () => {
    const wrong = vi.fn()
    vi.stubGlobal('reportError', wrong)
    setup()
    const places = [
      { id: 'a', label: 'Lost' },
      { id: 'b', label: 'Here', at: [22, 10] },
    ] as never
    render(<DotMap label="m" places={places} routes={[{ from: 'a', to: 'b', signal: 'live' }]} />)
    await pass(3)
    expect(nameOf('Here')?.dataset.side).toMatch(/right|left|above|below/)
    expect(nameOf('Lost')?.dataset.side).toBe('outside')
    expect(wrong).not.toHaveBeenCalled()
  })

  it('gives a place that takes the spot of another its own dot and name', async () => {
    const { read } = setup()
    const at = [22, 10] as const
    const { rerender } = render(<DotMap label="m" places={[{ id: 'a', label: 'Office', at }]} />)
    await pass(3)
    const [before, where] = [read()[dotOf(at)] ?? 0, nameOf('Office')?.style.transform]
    expect(where).toMatch(/^translate/)
    const watch = vi.spyOn(ResizeObserver.prototype, 'observe')
    rerender(<DotMap label="m" places={[{ id: 'b', label: 'Office', at }]} />)
    await pass(1)
    expect(nameOf('Office')?.style.transform).toBe(where)
    expect(nameOf('Office')?.dataset.side).toBe('right')
    expect(watch.mock.calls.map(([element]) => element)).toEqual([nameOf('Office')])
    expect(read()[dotOf(at)]).toBeCloseTo(before)
  })

  it('sends rings out of a place as soon as it works, also when its colour stays', async () => {
    const { read } = setup()
    const view = (signal: 'lit' | 'busy') => (
      <DotMap label="m" color="accent" places={[{ id: 'a', label: 'A', at: [22, 10], signal }]} />
    )
    const { rerender } = render(view('lit'))
    await pass(3)
    const rest = read()
    const most = async () => {
      let found = 0
      for (let i = 0; i < 45; i++) {
        await pass(0.1)
        found = Math.max(found, ...read().map((ink, dot) => ink - (rest[dot] ?? 0)))
      }
      return found
    }
    expect(await most()).toBe(0)
    rerender(view('busy'))
    expect(await most()).toBeGreaterThan(0.05)
  })

  it('keeps names at their places when the page moves to another screen', async () => {
    const { canvas } = setup()
    const at = [22, 10] as const
    const place = { id: 'a', label: 'Office', at }
    render(<DotMap label="m" places={[place]} onPlacePress={() => {}} />)
    /** How far the name is from its place, in dots. */
    const off = () => {
      const width = Number.parseFloat(canvas()?.style.width ?? '')
      const left = Number.parseFloat(nameOf('Office')?.style.transform.slice(10) ?? '')
      return (left - map.toMap(at)[0] * width) / 4
    }
    await pass(3)
    const before = off()
    vi.stubGlobal('devicePixelRatio', 1.3)
    fireEvent.click(screen.getByRole('button'))
    await pass(0.2)
    expect(canvas()?.width).not.toBe(800)
    expect(Math.abs(off() - before)).toBeLessThan(1)
  })
})
