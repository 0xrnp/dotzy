import { describe, expect, it } from 'vitest'
import type { Box } from './geometry'
import { type Route, type RouteEnd, type RouteLink, Router } from './route'

const box = (x: number, y: number, width = 160, height = 200): Box => ({ x, y, width, height })
const end = (id: string, at: Box, more: Partial<RouteEnd> = {}): RouteEnd => ({
  id,
  box: at,
  away: 0,
  ...more,
})
function run(
  boxes: Record<string, Box>,
  links: readonly RouteLink[],
  style: 'square' | 'curve' = 'square',
) {
  const routes = new Router().route(links, new Map(Object.entries(boxes)), {
    style,
    direction: 'right',
  })
  return links.map(({ key }) => {
    const route = routes.get(key)
    if (!route) throw new Error(`no route for ${key}`)
    return route
  })
}
const inside = ({ x, y, width, height }: Box, [px, py]: readonly [number, number]) =>
  px > x + 0.5 && px < x + width - 0.5 && py > y + 0.5 && py < y + height - 0.5
/** Looks at the lines between the points too. */
const runsThrough = (path: Route['path'], box: Box) =>
  path.some(([x, y], i) => {
    const [bx, by] = path[i - 1] ?? [x, y]
    return Array.from({ length: 41 }, (_, n) => n / 40).some((t) =>
      inside(box, [bx + (x - bx) * t, by + (y - by) * t]),
    )
  })

describe('Router', () => {
  const a = box(0, 0)
  const b = box(600, 100)

  it('leaves and arrives on the sides that face each other, at the named rows', () => {
    const link = { key: 'l', from: end('a', a, { row: 50 }), to: end('b', b, { row: 30 }) }
    const [there] = run({ a, b }, [link])
    expect(there?.from).toMatchObject({ side: 'right', x: 160, y: 50 })
    expect(there?.to).toMatchObject({ side: 'left', x: 600, y: 130 })
    const [back] = run({ a, b }, [{ key: 'l', from: link.to, to: link.from }])
    expect(back?.from.side).toBe('left')
    expect(back?.to.side).toBe('right')
  })

  it('uses the side it is told to', () => {
    const [route] = run({ a, b }, [
      { key: 'l', from: end('a', a, { side: 'bottom' }), to: end('b', b, { side: 'top' }) },
    ])
    expect(route?.from).toMatchObject({ side: 'bottom', y: 200 })
    expect(route?.to).toMatchObject({ side: 'top', y: 100 })
  })

  for (const style of ['square', 'curve'] as const) {
    it(`goes around what is in the way, also as a ${style} line`, () => {
      const boxes = { a, b, wall: box(300, -100, 160, 600), other: box(300, 540, 160, 200) }
      const [route] = run(
        boxes,
        [{ key: 'l', from: end('a', a, { row: 50 }), to: end('b', b, { row: 30 }) }],
        style,
      )
      for (const one of Object.values(boxes))
        expect(runsThrough(route?.path ?? [], one)).toBe(false)
    })
  }

  it('bends around a node on its way from a side to the top', () => {
    const boxes = { a, wall: box(300, 120, 160, 150), low: box(500, 400) }
    const [route] = run(
      boxes,
      [{ key: 'l', from: end('a', a, { row: 50 }), to: end('low', boxes.low, { side: 'top' }) }],
      'curve',
    )
    expect(route?.path.length).toBeGreaterThan(3)
    for (const one of Object.values(boxes)) expect(runsThrough(route?.path ?? [], one)).toBe(false)
  })

  it('keeps many links between two small nodes on their sides', () => {
    const [one, other] = [box(0, 0, 100, 40), box(400, 0, 100, 40)]
    const links = Array.from({ length: 8 }, (_, i) => ({
      key: String(i),
      from: end('one', one),
      to: end('other', other),
    }))
    const starts = run({ one, other }, links).map(({ from }) => from)
    expect(new Set(starts.map(({ y }) => y)).size).toBe(8)
    for (const { y } of starts) expect(y > 0 && y < 40).toBe(true)
  })

  it('leads 200 links to one node soon enough, and is rough only when asked', () => {
    const boxes: Record<string, Box> = { hub: box(2400, 1500) }
    const links = Array.from({ length: 200 }, (_, i) => {
      const at = box((i % 20) * 260, Math.floor(i / 20) * 300 + (i % 20 === 9 ? 150 : 0))
      boxes[i] = at
      return {
        key: String(i),
        from: end(String(i), at, { row: 60 }),
        to: end('hub', boxes.hub ?? at, { row: 30 }),
      }
    })
    const all = new Map(Object.entries(boxes))
    const options = { style: 'square', direction: 'right' } as const
    const start = performance.now()
    const router = new Router()
    const rough = router.route(links, all, { ...options, rough: true })
    const exact = router.route(links, all, options)
    // It took 27 seconds once. This leaves room for a slow machine.
    expect(performance.now() - start).toBeLessThan(2000)
    expect(rough.size).toBe(200)
    expect([...exact]).toEqual([...new Router().route(links, all, options)])
  })

  it('gives links in one channel lanes of their own', () => {
    const c = box(600, 400)
    const routes = run({ a, b, c }, [
      { key: '1', from: end('a', a, { row: 50 }), to: end('b', b, { row: 100 }) },
      { key: '2', from: end('a', a, { row: 80 }), to: end('c', c, { row: 100 }) },
    ])
    const lanes = routes.map(({ path }) => {
      const upright = path.find(([x], i) => i > 0 && path[i - 1]?.[0] === x)
      return upright?.[0] ?? 0
    })
    expect(Math.abs((lanes[0] ?? 0) - (lanes[1] ?? 0))).toBeGreaterThanOrEqual(8)
  })

  it('leads links to one row along one trunk', () => {
    const c = box(0, 400)
    const routes = run({ a, b, c }, [
      { key: '1', from: end('a', a, { row: 50 }), to: end('b', b, { row: 30 }) },
      { key: '2', from: end('c', c, { row: 50 }), to: end('b', b, { row: 30 }) },
    ])
    const ends = routes.map(({ path }) => path.at(-1))
    expect(ends[0]).toEqual(ends[1])
  })

  it('comes back to its own node without crossing it', () => {
    const [route] = run({ a }, [
      { key: 'l', from: end('a', a, { row: 40 }), to: end('a', a, { row: 120 }) },
    ])
    expect(runsThrough(route?.path ?? [], a)).toBe(false)
  })

  it('still draws something when nodes lie on top of each other', () => {
    const [route] = run({ a, b: box(20, 20) }, [
      { key: 'l', from: end('a', a, { row: 40 }), to: end('b', box(20, 20), { row: 40 }) },
    ])
    expect(route?.path.length).toBeGreaterThan(1)
  })
})
