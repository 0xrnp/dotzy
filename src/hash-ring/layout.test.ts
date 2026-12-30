import { describe, expect, it } from 'vitest'
import type { Point } from '../engine/geometry'
import { placeOf } from './hash'
import { arrangeRing, markKey, nameKey, type RingShape } from './layout'

const HEIGHT = 19
/** As wide as letters of the usual size, and no wider than the style allows. */
const sizes = {
  node: (id: string) => ({ width: Math.min(110, (id.length - 5) * 7.4), height: HEIGHT }),
  label: () => ({ width: 0, height: 0 }),
}
const shapeOf = (servers: string[], keys: string[], first: string[] = []): RingShape => {
  const at = (id: string) => ({ id, at: placeOf(id) })
  const standing = servers.map(at)
  return {
    servers: standing,
    keys: keys.map(at),
    standing,
    wires: keys.map((key) => ({ key: `wire ${key}`, from: key, to: servers[0] ?? '' })),
    first,
  }
}
const some = (name: string, count: number) =>
  Array.from({ length: count }, (_, i) => `${name} ${i}`)

/** What stands in the way of reading this drawing. */
function wrongWith(shape: RingShape, room: number): string[] {
  const plan = arrangeRing(shape, sizes, room)
  const wrong: string[] = []
  const names = [...plan.named].map((id) => {
    const { width, height } = sizes.node(nameKey(id))
    const [x, y] = plan.nodes.get(nameKey(id)) ?? [0, 0]
    return {
      id,
      left: x - width / 2,
      right: x + width / 2,
      top: y - height / 2,
      end: y + height / 2,
    }
  })
  names.forEach((one, i) => {
    if (one.left < 0 || one.top < 0 || one.right > plan.width || one.end > plan.height)
      wrong.push(`${one.id} is outside`)
    for (const other of names.slice(i + 1))
      if (
        one.left < other.right &&
        other.left < one.right &&
        one.top < other.end &&
        other.top < one.end
      )
        wrong.push(`${one.id} lies on ${other.id}`)
    for (const { id } of [...shape.servers, ...shape.keys]) {
      const [x, y] = plan.nodes.get(markKey(id)) ?? [0, 0]
      if (x > one.left && x < one.right && y > one.top && y < one.end)
        wrong.push(`${one.id} lies on the mark of ${id}`)
    }
  })
  const outside = ([x, y]: Point) => x < 0 || y < 0 || x > plan.width || y > plan.height
  for (const [key, path] of plan.paths) if (path.some(outside)) wrong.push(`${key} is outside`)
  if (room >= 200 && plan.width > room) wrong.push(`it is ${plan.width} wide`)
  return wrong
}

describe('arrangeRing', () => {
  it('keeps names inside and apart, however many there are', () => {
    const wrong: string[] = []
    for (const room of [280, 320, 460, 900])
      for (const servers of [0, 1, 3, 8, 40, 200])
        for (const keys of [0, 1, 7, 20, 80])
          for (const name of ['k', 'customer record']) {
            const all = some(name, keys)
            const shape = shapeOf(some('cache', servers), all, all.slice(0, 5))
            for (const problem of wrongWith(shape, room))
              wrong.push(`${servers} servers, ${keys} keys, ${room}: ${problem}`)
          }
    expect(wrong).toEqual([])
  })

  it('names everything when there is room, and only what the step is about when there is none', () => {
    const few = shapeOf(['A', 'B'], ['tea', 'milk', 'rice'])
    expect(arrangeRing(few, sizes, 320).named.size).toBe(5)
    const keys = some('user', 40)
    const { named } = arrangeRing(shapeOf(['A', 'B'], keys, ['user 3']), sizes, 320)
    expect([...named]).toEqual(['A', 'B', 'user 3'])
  })

  it('stands still when another key is named or a server goes', () => {
    const shape = shapeOf(['A', 'B', 'C'], some('user', 40))
    const plan = arrangeRing(shape, sizes, 320)
    const next = arrangeRing(
      { ...shape, first: ['user 3', 'user 9'], standing: shape.standing.slice(1) },
      sizes,
      320,
    )
    expect([next.width, next.height]).toEqual([plan.width, plan.height])
    for (const { id } of [...shape.servers, ...shape.keys])
      expect(next.nodes.get(markKey(id))).toEqual(plan.nodes.get(markKey(id)))
  })

  it('leads every wire clockwise', () => {
    const at = (id: string, at: number) => ({ id, at })
    const shape: RingShape = {
      servers: [at('A', 90)],
      keys: [at('near', 60), at('far', 100)],
      standing: [at('A', 90)],
      wires: ['near', 'far'].map((from) => ({ key: from, from, to: 'A' })),
      first: [],
    }
    const { paths, width, height } = arrangeRing(shape, sizes, 400)
    const turned = (key: string) => {
      const angles = (paths.get(key) ?? []).map(([x, y]) =>
        Math.atan2(y - height / 2, x - width / 2),
      )
      const steps = angles.slice(1).map((angle, i) => {
        const by = angle - (angles[i] ?? 0)
        return Math.atan2(Math.sin(by), Math.cos(by))
      })
      expect(Math.min(...steps)).toBeGreaterThan(0)
      return (steps.reduce((a, b) => a + b, 0) * 180) / Math.PI
    }
    expect(turned('near')).toBeCloseTo(30, -1)
    expect(turned('far')).toBeCloseTo(350, -1)
  })

  it('draws a large ring in a moment', () => {
    const start = performance.now()
    arrangeRing(shapeOf(some('cache', 640), some('user', 80)), sizes, 900)
    expect(performance.now() - start).toBeLessThan(1000)
  })
})
