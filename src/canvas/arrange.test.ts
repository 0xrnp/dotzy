import { describe, expect, it } from 'vitest'
import { arrange } from './arrange'
import { around, overlaps, union } from './geometry'

const nodes = Array.from({ length: 40 }, (_, i) => ({
  id: `n${i}`,
  width: 120 + (i % 5) * 30,
  height: 60 + (i % 7) * 40,
  group: i % 4 === 0 ? undefined : `g${i % 4}`,
}))
const links = nodes.slice(1).map(({ id }, i) => ({ from: id, to: `n${Math.floor(i / 3)}` }))

describe('arrange', () => {
  it('gives the same places every time', () => {
    expect([...arrange(nodes, links)]).toEqual([...arrange(nodes, links)])
  })

  it('never lets nodes overlap, and keeps groups apart', () => {
    for (const direction of ['right', 'left', 'down', 'up'] as const) {
      const places = arrange(nodes, links, { direction })
      const boxes = nodes.map((node) => ({ ...node, ...(places.get(node.id) ?? { x: 0, y: 0 }) }))
      boxes.forEach((a, i) => {
        for (const b of boxes.slice(i + 1)) expect(overlaps(a, b), `${a.id} ${b.id}`).toBe(false)
      })
      const areas = ['g1', 'g2', 'g3'].flatMap((group) => {
        const inside = union(boxes.filter((one) => one.group === group))
        return inside ? [around(inside)] : []
      })
      areas.forEach((a, i) => {
        for (const b of areas.slice(i + 1)) expect(overlaps(a, b)).toBe(false)
      })
    }
  })

  it('puts what a link leads to in its direction', () => {
    const three = ['a', 'b', 'c'].map((id) => ({ id }))
    const chain = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'c' },
    ]
    const at = (direction: 'right' | 'left' | 'down') => {
      const places = arrange(three, chain, { direction })
      return ['a', 'b', 'c'].map((id) => places.get(id) ?? { x: 0, y: 0 })
    }
    const [a, b, c] = at('right')
    expect((a?.x ?? 0) < (b?.x ?? 0) && (b?.x ?? 0) < (c?.x ?? 0)).toBe(true)
    const [d, e] = at('left')
    expect((d?.x ?? 0) > (e?.x ?? 0)).toBe(true)
    const [f, g] = at('down')
    expect((f?.y ?? 0) < (g?.y ?? 0)).toBe(true)
  })

  it('does not stack everything that leads to one node in a single column', () => {
    const crowd = Array.from({ length: 31 }, (_, i) => ({ id: `${i}`, width: 200, height: 200 }))
    const places = arrange(
      crowd,
      crowd.slice(1).map(({ id }) => ({ from: id, to: '0' })),
    )
    const all = union(crowd.map((one) => ({ ...one, ...(places.get(one.id) ?? { x: 0, y: 0 }) })))
    expect((all?.width ?? 0) / (all?.height ?? 1)).toBeGreaterThan(0.6)
  })

  it('packs a hundred groups soon enough, without an overlap', () => {
    const many = Array.from({ length: 200 }, (_, i) => ({ id: `${i}`, group: `g${i >> 1}` }))
    const start = performance.now()
    const places = arrange(
      many,
      many.map(({ id }, i) => ({ from: id, to: `${(i * 7 + 3) % 200}` })),
    )
    // It took more than a minute once. This leaves room for a slow machine.
    expect(performance.now() - start).toBeLessThan(1000)
    const areas = many.flatMap(({ id }, i) => {
      const [a, b] = [places.get(id), places.get(`${i + 1}`)]
      const size = { width: 200, height: 40 }
      const both =
        i % 2 === 0 && a && b
          ? union([
              { ...a, ...size },
              { ...b, ...size },
            ])
          : null
      return both ? [around(both)] : []
    })
    expect(areas.length).toBe(100)
    areas.forEach((a, i) => {
      for (const b of areas.slice(i + 1)) expect(overlaps(a, b)).toBe(false)
    })
  })

  it('copes with circles, links to nowhere and no nodes at all', () => {
    const pair = [{ id: 'a' }, { id: 'b' }]
    const circle = [
      { from: 'a', to: 'b' },
      { from: 'b', to: 'a' },
      { from: 'a', to: 'a' },
      { from: 'a', to: 'gone' },
    ]
    expect(arrange(pair, circle).size).toBe(2)
    expect(arrange([], []).size).toBe(0)
  })
})
