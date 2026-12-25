import { act, fireEvent, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, stop } from '../dot-board/canvas.test.helper'
import { Board } from '../engine/board'
import type { Wire } from '../engine/wire'
import { WireBeam, type WireBeamProps } from '.'

type Place = [left: number, top: number, width: number, height: number]

/** The test browser knows no places, so the elements get them here, by their id. */
const places: Record<string, Place> = {}
let measured = 0
let hidden = false
let wires: readonly Wire[] = []

beforeEach(() => {
  vi.useFakeTimers()
  Object.assign(places, {
    a: [0, 0, 100, 40],
    b: [400, 200, 100, 40],
    c: [0, 200, 100, 40],
    view: [0, 0, 120, 60],
  })
  measured = 0
  hidden = false
  wires = []
  // The nearest box that is positioned, as in a browser, and nothing while the page hides it.
  Object.defineProperty(HTMLElement.prototype, 'offsetParent', {
    configurable: true,
    get(this: HTMLElement) {
      return hidden ? null : this.parentElement?.closest('[data-box]')
    },
  })
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    measured++
    const place = places[this.id]
    return place ? new DOMRect(...place) : new DOMRect(0, 0, 600, 400)
  })
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(600)
  const { update } = Board.prototype
  vi.spyOn(Board.prototype, 'update').mockImplementation(function (this: Board, options) {
    if (options.wires) wires = options.wires
    update.call(this, options)
  })
})
afterEach(stop)

/** The two ends of a wire, from the corner of the box. */
function endsOf(wire: Wire | undefined): [number, number][] {
  const canvas = document.querySelector<HTMLElement>('[data-host] canvas')
  const [left, top] = [canvas?.style.left, canvas?.style.top].map((n) =>
    Number.parseFloat(n ?? '0'),
  )
  const points = wire?.track?.points ?? []
  return [points[0], points.at(-1)].map((point) => [
    Math.round((point?.[0] ?? 0) + (left ?? 0)),
    Math.round((point?.[1] ?? 0) + (top ?? 0)),
  ])
}

const Boxes = ({ beams, extra }: { beams: WireBeamProps[]; extra?: boolean }) => (
  <div data-box="" data-testid="box">
    <b id="a">a</b>
    <b id="b">b</b>
    {extra === false ? null : <b id="c">c</b>}
    {beams.map((beam) => (
      <WireBeam key={`${beam.from}-${beam.to}`} {...beam} />
    ))}
  </div>
)

const Refs = () => {
  const [from, to] = [useRef<HTMLElement>(null), useRef<HTMLElement>(null)]
  return (
    <div data-box="">
      <WireBeam from={from} to={to} fromSide="bottom" toSide="bottom" />
      <b id="a" ref={from} />
      <b id="b" ref={to} />
    </div>
  )
}

describe('WireBeam', () => {
  it('goes from the side of one element to the side of the other', async () => {
    render(<Boxes beams={[{ from: 'a', to: 'b' }]} />)
    await pass(1)
    expect(endsOf(wires[0])).toEqual([
      [103, 20],
      [397, 220],
    ])
  })

  it('takes the sides it is told, and refs as well as ids', async () => {
    render(<Refs />)
    await pass(1)
    expect(endsOf(wires[0])).toEqual([
      [50, 43],
      [450, 243],
    ])
  })

  it('measures nothing while everything is still, also with traffic on the wire', async () => {
    render(<Boxes beams={[{ from: 'a', to: 'b', signal: 'live' }]} />)
    await pass(1)
    const before = measured
    const phase = wires[0]?.phase
    await pass(1)
    expect(measured).toBe(before)
    expect(wires[0]?.phase).not.toBe(phase)
  })

  it('follows an element that is dragged, and one in a parent that scrolls', async () => {
    render(<Boxes beams={[{ from: 'a', to: 'b' }]} />)
    await pass(1)
    places.b = [500, 300, 100, 40]
    fireEvent.pointerDown(screen.getByText('b'))
    await pass(1)
    expect(endsOf(wires[0])[1]).toEqual([497, 320])
    // Still held, so the next move is seen without another sign.
    places.b = [450, 300, 100, 40]
    await pass(1)
    expect(endsOf(wires[0])[1]).toEqual([447, 320])
    fireEvent.pointerUp(window)
    await pass(1)
    places.a = [0, 50, 100, 40]
    fireEvent.scroll(screen.getByText('a'))
    await pass(1)
    expect(endsOf(wires[0])[0]).toEqual([103, 70])
  })

  it('ends at the edge of a list when its element is scrolled out of it', async () => {
    places.a = [0, 300, 100, 40]
    render(
      <div data-box="">
        <div id="view" style={{ overflow: 'auto' }}>
          <b id="a" />
        </div>
        <b id="b" />
        <WireBeam from="a" to="b" fromSide="right" toSide="left" />
      </div>,
    )
    await pass(1)
    expect(endsOf(wires[0])[0]).toEqual([103, 60])
  })

  it('waits for an element that is not there, and takes the one that comes', async () => {
    const beams: WireBeamProps[] = [{ from: 'a', to: 'c' }]
    const { rerender } = render(<Boxes beams={beams} extra={false} />)
    await pass(1)
    expect(wires[0]?.track?.length).toBe(0)
    rerender(<Boxes beams={beams} />)
    await pass(1.5)
    expect(endsOf(wires[0])[1]).toEqual([50, 197])
    rerender(<Boxes beams={beams} extra={false} />)
    await pass(1)
    expect(wires[0]?.track?.length).toBe(0)
  })

  it('finds its box when a section around it was hidden at first', async () => {
    const shown: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: () => void) {
          shown.push(tell)
        }
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    )
    hidden = true
    render(
      <div data-box="">
        <b id="a" />
        <b id="b" />
        <section>
          <WireBeam from="a" to="b" fromSide="right" toSide="left" />
        </section>
      </div>,
    )
    await pass(1)
    hidden = false
    act(() => {
      for (const tell of shown) tell()
    })
    await pass(1.5)
    expect(endsOf(wires[0])).toEqual([
      [103, 20],
      [397, 220],
    ])
  })

  it('has a wire back beside it with both', async () => {
    const { rerender } = render(<Boxes beams={[{ from: 'a', to: 'b', both: true }]} />)
    await pass(1)
    expect(wires).toHaveLength(2)
    const [there, back] = wires.map(endsOf)
    expect(there?.[0]?.[0]).toBe(103)
    expect(back?.[0]?.[0]).toBe(397)
    expect(there?.[0]?.[1]).toBeLessThan(back?.[1]?.[1] ?? 0)
    rerender(<Boxes beams={[{ from: 'a', to: 'b' }]} />)
    await pass(0.5)
    expect(wires).toHaveLength(1)
  })

  it('shows signals and colours like any other wire', async () => {
    const { rerender } = render(
      <Boxes beams={[{ from: 'a', to: 'b', signal: 'busy', value: 0.4, color: 'good' }]} />,
    )
    await pass(2)
    expect(wires[0]?.value.lit).toBeCloseTo(0.4, 1)
    expect(wires[0]?.light).toBe('good')
    rerender(<Boxes beams={[{ from: 'a', to: 'b', signal: 'failed', color: 'good' }]} />)
    await pass(2)
    expect(wires[0]?.target.snap).toBe(1)
    expect(wires[0]?.light).toBe('hot')
  })

  it('has one canvas for all of a box, which the next one takes over', async () => {
    const one: WireBeamProps = { from: 'a', to: 'b', className: 'one' }
    const two: WireBeamProps = { from: 'a', to: 'c', className: 'two' }
    const { rerender, unmount } = render(<Boxes beams={[one, two]} />)
    await pass(1)
    const hosts = () => [...document.querySelectorAll('[data-host]')].map((host) => host.className)
    expect(hosts()).toEqual(['dz-wire-beam one'])
    expect(wires).toHaveLength(2)
    rerender(
      <div data-box="">
        <b id="a" />
        <b id="b" />
        <b id="c" />
        <WireBeam {...two} />
      </div>,
    )
    await pass(1)
    expect(hosts()).toHaveLength(1)
    unmount()
    await pass(1)
    const before = measured
    fireEvent.scroll(window)
    await pass(1)
    expect(measured).toBe(before)
  })

  it('survives nonsense', async () => {
    const report = vi.fn()
    vi.stubGlobal('reportError', report)
    places.b = [0, 0, 100, 40]
    render(
      <Boxes
        beams={[
          { from: 'a', to: 'a' },
          { from: '', to: 'nobody' },
          { from: 'a', to: 'b', value: Number.NaN, curve: Number.NaN, rate: Number.NaN },
          { from: 'a', to: 'c', curve: Number.POSITIVE_INFINITY },
        ]}
      />,
    )
    await pass(1)
    expect(report).not.toHaveBeenCalled()
  })

  it('says its state only when it has words for it', () => {
    const { container } = render(
      <Boxes
        beams={[
          { from: 'a', to: 'b', label: 'The tides reach the plan' },
          { from: 'a', to: 'c' },
        ]}
      />,
    )
    expect(container.textContent).toBe('abcThe tides reach the plan')
    for (const canvas of container.querySelectorAll('canvas'))
      expect(canvas.closest('[aria-hidden="true"]')).toBeTruthy()
  })

  it('draws on a page that came from a server', async () => {
    const page = <Boxes beams={[{ from: 'a', to: 'b' }]} />
    const home = document.body.appendChild(document.createElement('div'))
    home.innerHTML = renderToString(page)
    let leave = () => {}
    act(() => {
      const root = hydrateRoot(home, page)
      leave = () => root.unmount()
    })
    await pass(1)
    expect(endsOf(wires[0])).toEqual([
      [103, 20],
      [397, 220],
    ])
    act(leave)
    home.remove()
  })

  it('is empty in the HTML of a server', () => {
    const html = renderToString(<WireBeam from="a" to="b" signal="live" label="They talk" />)
    expect(html).toContain('They talk')
    expect(html).not.toContain('style=')
  })
})
