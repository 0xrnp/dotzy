import { describe, expect, it } from 'vitest'
import { type Arrangement, arrange, type Edge, linkKey, place } from './layout'

const links = (text: string): Edge[] =>
  text
    .split(/\s+/)
    .filter(Boolean)
    .map((pair) => {
      const [from = '', to = ''] = pair.split('>')
      return { from, to }
    })
const names = (arrangement: Arrangement) =>
  arrangement.columns.map((column) => column.flatMap(({ node }) => (node === null ? [] : [node])))
const plan = (ids: string, text = '') => arrange(ids.split(' ').filter(Boolean), links(text))
const widths = (ids: string, width = 90) => new Map(ids.split(' ').map((id) => [id, width]))

/** Pairs of links that cross between two columns. */
function crossings({ columns, routes }: Arrangement) {
  const height = new Map(columns.flatMap((column) => column.map((slot, i) => [slot, i])))
  const segments = routes.flatMap(({ slots }) =>
    slots.slice(1).map((slot, i) => [slots[i], slot] as const),
  )
  let count = 0
  segments.forEach(([a, b], i) => {
    for (const [c, d] of segments.slice(i + 1)) {
      if (!a || !c || a.column !== c.column || b.column !== d.column) continue
      const start = (height.get(a) ?? 0) - (height.get(c) ?? 0)
      const end = (height.get(b) ?? 0) - (height.get(d) ?? 0)
      if (start * end < 0) count++
    }
  })
  return count
}

describe('arrange', () => {
  it('uses the longest path for the column, not the shortest', () => {
    expect(names(plan('a b c d', 'a>d a>b b>c c>d'))).toEqual([['a'], ['b'], ['c'], ['d']])
  })

  it('puts names that nobody depends on in the last column', () => {
    const columns = names(plan('db cache api site report', 'db>api api>site db>report cache>api'))
    expect(columns[0]?.toSorted()).toEqual(['cache', 'db'])
    expect(columns.at(-1)?.toSorted()).toEqual(['report', 'site'])
  })

  it('gives a long link one passage in every column it crosses', () => {
    const { routes } = plan('a b c d', 'a>b b>c c>d a>d')
    const long = routes.find(({ key }) => key === linkKey({ from: 'a', to: 'd' }))
    expect(long?.slots.map(({ column, node }) => [column, node])).toEqual([
      [0, 'a'],
      [1, null],
      [2, null],
      [3, 'd'],
    ])
  })

  it('orders columns so that links cross less', () => {
    expect(crossings(plan('a b c x y z', 'a>z b>y c>x'))).toBe(0)
  })

  it.each([
    ['two names', 'a b', 'a>b b>a', [['a'], ['b']]],
    ['every name', 'a b c', 'a>b b>c c>a', [['a'], ['b'], ['c']]],
    [
      'a way in and a way out',
      'c b a in out',
      'in>a a>b b>c c>a b>out',
      [['in'], ['a'], ['b'], ['c', 'out']],
    ],
  ])('survives a cycle of %s', (_, ids, text, expected) => {
    const arrangement = plan(ids, text)
    expect(names(arrangement).map((column) => column.toSorted())).toEqual(expected)
    expect(arrangement.routes).toHaveLength(links(text).length)
  })

  it('runs the link that closes a cycle backwards, through passages', () => {
    const back = plan('a b c', 'a>b b>c c>a').routes.at(-1)
    expect(back?.slots.map(({ column, node }) => [column, node])).toEqual([
      [2, 'c'],
      [1, null],
      [0, 'a'],
    ])
  })

  it('ignores what it cannot draw, and says why', () => {
    const { routes, skipped } = plan('a b a', 'a>b a>b a>ghost ghost>b a>a')
    expect(routes.map(({ from, to }) => [from, to])).toEqual([['a', 'b']])
    expect(skipped).toHaveLength(5)
    expect(skipped.filter((text) => text.includes('no node "ghost"'))).toHaveLength(2)
  })

  it('handles no nodes, one node and no links', () => {
    expect(plan('')).toEqual({ columns: [], routes: [], skipped: [] })
    expect(names(plan('a'))).toEqual([['a']])
    expect(names(plan('a b c'))).toEqual([['a', 'b', 'c']])
  })

  it('keeps ids apart that would look the same when joined', () => {
    expect(linkKey({ from: 'a>b', to: 'c' })).not.toBe(linkKey({ from: 'a', to: 'b>c' }))
  })

  it('survives a very long chain', () => {
    const ids = Array.from({ length: 3000 }, (_, i) => `n${i}`)
    const chain = ids.slice(1).map((to, i) => ({ from: ids[i] ?? '', to }))
    expect(arrange(ids, chain).columns).toHaveLength(3000)
  })
})

describe('place', () => {
  const shop = 'catalog search orders checkout products-db orders-db browse buy card'
  const needs =
    'products-db>catalog products-db>search orders-db>orders card>checkout orders>checkout ' +
    'catalog>browse search>browse orders>browse catalog>buy checkout>buy'

  it('gives the same result for the same input', () => {
    const once = place(plan(shop, needs), widths(shop), 1100)
    expect(place(plan(shop, needs), widths(shop), 1100)).toEqual(once)
  })

  it('fills the space it has, and grows past it when that is too narrow', () => {
    const arrangement = plan(shop, needs)
    expect(place(arrangement, widths(shop), 1100).width).toBe(1100)
    expect(place(arrangement, widths(shop), 320).width).toBeGreaterThan(500)
  })

  it('keeps names in one column apart', () => {
    const { names } = place(plan('a b c d e f g h'), widths('a b c d e f g h'), 400)
    const heights = [...names.values()].map(([, y]) => y).sort((a, b) => a - b)
    heights.slice(1).forEach((y, i) => {
      expect(y - (heights[i] ?? 0)).toBeGreaterThanOrEqual(44)
    })
  })

  it.each([
    ['a shop', shop, needs],
    ['a cycle', 'a b c d', 'a>b b>c c>a a>d c>d d>b'],
  ])('never draws a link of %s across a name', (_, ids, text) => {
    const sizes = new Map(ids.split(' ').map((id, i) => [id, 40 + ((i * 67) % 160)]))
    for (const available of [320, 1100]) {
      const { names, paths } = place(plan(ids, text), sizes, available)
      for (const [key, path] of paths) {
        for (const [id, [left, y]] of names) {
          const right = left + (sizes.get(id) ?? 0)
          const hit = path.some(([px, py]) => px > left && px < right && Math.abs(py - y) < 13)
          expect(hit, `${key} crosses ${id}`).toBe(false)
        }
      }
    }
  })

  it('starts and ends a link beside its names', () => {
    const { names, paths } = place(plan('a b', 'a>b b>a'), widths('a b'), 600)
    const [ax = 0, ay] = names.get('a') ?? []
    const [bx = 0] = names.get('b') ?? []
    const forward = paths.get(linkKey({ from: 'a', to: 'b' }))
    expect(forward?.[0]).toEqual([ax + 94, ay])
    expect(forward?.at(-1)?.[0]).toBe(bx - 4)
    const back = paths.get(linkKey({ from: 'b', to: 'a' }))
    expect(back?.[0]?.[0]).toBe(bx - 4)
    expect(back?.at(-1)?.[0]).toBe(ax + 94)
    expect(back?.[0]?.[1]).not.toBe(ay)
  })
})

it('arranges a dense graph without holding up the page', () => {
  const layer = (name: string) => Array.from({ length: 60 }, (_, i) => `${name}${i}`)
  const [a, b, c] = [layer('a'), layer('b'), layer('c')]
  const all = (from: string[], to: string[]) =>
    from.flatMap((start) => to.map((end) => ({ from: start, to: end })))
  const before = performance.now()
  const { columns } = arrange([...a, ...b, ...c], [...all(a, b), ...all(b, c)])
  expect(columns.map(({ length }) => length)).toEqual([60, 60, 60])
  expect(performance.now() - before).toBeLessThan(1000)
})
