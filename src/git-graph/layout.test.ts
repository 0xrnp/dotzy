import { describe, expect, it } from 'vitest'
import type { Point } from '../engine/geometry'
import { arrangeCommits, type GraphLayout, type Knot, lineOf, placeCommits } from './layout'

/** `'c: b x'` is a commit `c` made from `b` and `x`. */
const read = (...lines: string[]): Knot[] =>
  lines.map((line) => {
    const [id = '', parents = ''] = line.split(':')
    return { id, parents: parents.split(' ').filter(Boolean) }
  })
const lanesOf = ({ rows }: GraphLayout) => rows.map(({ id, lane }) => `${id}${lane}`).join(' ')
const order = (knots: Knot[]) =>
  arrangeCommits(knots)
    .rows.map(({ id }) => id)
    .join(' ')

const sizes = {
  node: () => ({ width: 600, height: 36 }),
  label: () => ({ width: 0, height: 0 }),
}
const place = (layout: GraphLayout, room = 600) => placeCommits(layout, sizes, room)
/** Where the wire of a commit begins and ends, from the parent up to the commit. */
function endsOf(layout: GraphLayout, commit: string, parent: string) {
  const link = layout.links.find(
    (one) => layout.rows[one.from]?.id === commit && one.parent === parent,
  )
  const path = place(layout).paths.get(link?.key ?? '') ?? []
  return { low: path[0] as Point, high: path.at(-1) as Point }
}

describe('the lanes of a history', () => {
  it('puts a straight history in one lane', () => {
    const layout = arrangeCommits(read('c: b', 'b: a', 'a:'))
    expect(lanesOf(layout)).toBe('c0 b0 a0')
    expect(layout).toMatchObject({ lanes: 1, left: 0, problems: [] })
    expect(layout.links).toHaveLength(2)
  })

  it('gives a branch a lane from its merge to where it began', () => {
    const layout = arrangeCommits(read('m: c y', 'y: x', 'c: a', 'x: a', 'a:'))
    expect(lanesOf(layout)).toBe('m0 y1 c0 x1 a0')
    expect(layout.rows[0]?.merged).toEqual(['y'])
    expect(layout.lanes).toBe(2)
  })

  it('keeps two branches at once apart, and uses a lane again when its branch has ended', () => {
    const layout = arrangeCommits(
      read('m: k y', 'k: c x', 'y: c', 'x: c', 'c: b z', 'z: b', 'b: a', 'a:'),
    )
    expect(lanesOf(layout)).toBe('m0 k0 y1 x2 c0 z1 b0 a0')
    expect(layout.lanes).toBe(3)
  })

  it('draws a merge of many branches with a lane for each', () => {
    const layout = arrangeCommits(read('o: a b c d', 'a: r', 'b: r', 'c: r', 'd: r', 'r:'))
    expect(lanesOf(layout)).toBe('o0 a0 b1 c2 d3 r0')
    expect(layout.rows[0]?.merged).toEqual(['b', 'c', 'd'])
  })

  it('leaves the first lane to the line of the newest commit, whatever else there is', () => {
    const layout = arrangeCommits(
      read('n: c', 'p: b', 'q: b', 'c: b q', 'b: a p2', 'p2: a', 'a: z', 'z:'),
    )
    const line = lineOf(layout, 'n')
    expect([...line]).toEqual(['n', 'c', 'b', 'a', 'z'])
    for (const { id, lane } of layout.rows) if (line.has(id)) expect(lane, id).toBe(0)
  })

  it('draws histories that have nothing in common', () => {
    const layout = arrangeCommits(read('b: a', 'y: x', 'a:', 'x:', 'alone:'))
    expect(lanesOf(layout)).toBe('b0 y1 a0 x1 alone0')
    expect(layout.links).toHaveLength(2)
  })

  it('joins a wire to a lane that leads to the same commit already', () => {
    const layout = arrangeCommits(read('m: k', 'x: y', 'k: a y', 'a: r', 'y: r', 'r:'))
    expect(lanesOf(layout)).toBe('m0 x1 k0 a0 y1 r0')
    const link = layout.links.find(({ parent, first }) => parent === 'y' && !first)
    expect(link).toMatchObject({ lane: 1, short: true })
  })

  it('never lets a wire run through a commit of another line', () => {
    // Many branches from many places, always the same ones.
    let seed = 7
    const next = (most: number) => {
      seed = (seed * 16807) % 2147483647
      return seed % most
    }
    const knots = Array.from({ length: 300 }, (_, i): Knot => {
      const parents = Array.from({ length: 1 + (next(4) === 0 ? 1 + next(2) : 0) }, () =>
        String(i + 1 + next(9)),
      )
      return { id: String(i), parents }
    })
    const { rows, links } = arrangeCommits(knots)
    for (const { from, to, lane, short } of links) {
      const end = short ? from + 1 : (to ?? rows.length)
      for (let row = from + 1; row < end; row++)
        expect(rows[row]?.lane, `row ${row} beside the wire from ${from}`).not.toBe(lane)
    }
  })
})

describe('a history that is not whole', () => {
  it('leads out at the bottom to a parent that is not in the list', () => {
    const layout = arrangeCommits(read('c: b', 'b: gone'))
    expect(layout.links.at(-1)).toMatchObject({ parent: 'gone', to: null, short: false })
    expect(layout.problems).toEqual([])
    const { low, high } = endsOf(layout, 'b', 'gone')
    expect(low[1]).toBe(place(layout).height)
    expect(low[1]).toBeGreaterThan(high[1])
  })

  it('stays in one lane when the list leaves out most parents, as a log of one file does', () => {
    const { rows, links, lanes } = arrangeCommits(
      Array.from({ length: 40 }, (_, i) => ({ id: `c${i}`, parents: [`left out ${i}`] })),
    )
    expect(lanes).toBe(1)
    expect(new Set(rows.map(({ lane }) => lane))).toEqual(new Set([0]))
    // Each wire ends before the next commit, because it does not lead there. The last goes on.
    expect(links.map(({ short }) => short)).toEqual([...Array(39).fill(true), false])
  })

  it('takes no lane for what was merged when the list has only one branch', () => {
    const layout = arrangeCommits(
      Array.from({ length: 40 }, (_, i) => ({ id: `${i}`, parents: [`${i + 1}`, `gone${i}`] })),
    )
    expect(layout.lanes).toBeLessThanOrEqual(3)
  })

  it('puts no other commit where the wire to something unknown ends', () => {
    expect(lanesOf(arrangeCommits(read('m: a gone', 'h: a', 'a:')))).toBe('m0 h2 a0')
  })

  it('draws the newest up to the limit, and counts the rest', () => {
    const knots = read('e: d', 'd: c', 'c: b', 'b: a', 'a:')
    const layout = arrangeCommits(knots, 2)
    expect(layout.rows.map(({ id }) => id)).toEqual(['e', 'd'])
    expect(layout).toMatchObject({ left: 3, problems: [] })
    expect(layout.links.at(-1)).toMatchObject({ parent: 'c', to: null })
    expect(arrangeCommits(knots, Number.NaN).left).toBe(0)
    expect(arrangeCommits(knots, -3)).toMatchObject({ rows: [], left: 5 })
  })

  it('is empty for no commits', () => {
    expect(arrangeCommits([])).toMatchObject({ rows: [], links: [], lanes: 0, left: 0 })
  })
})

describe('a wrong list', () => {
  it('takes the first of two commits with one id', () => {
    const layout = arrangeCommits(read('b: a', 'a:', 'b:'))
    expect(lanesOf(layout)).toBe('b0 a0')
    expect(layout.problems).toEqual(['commit "b" is listed more than once'])
  })

  it('cuts a circle, and still draws every commit once', () => {
    const layout = arrangeCommits(read('c: b', 'b: a', 'a: c', 'own: own'))
    expect(layout.rows.map(({ id }) => id).toSorted()).toEqual(['a', 'b', 'c', 'own'])
    expect(layout.problems).toEqual([
      'commit "c" comes after itself, so its link to "a" is ignored',
      'commit "own" comes after itself, so its link to "own" is ignored',
    ])
    for (const { from, to } of layout.links) expect(to).toBeGreaterThan(from)
  })

  it('takes a parent that is named twice once', () => {
    expect(arrangeCommits(read('b: a a', 'a:')).links).toHaveLength(1)
  })
})

describe('the order of the rows', () => {
  it('keeps the order of git log', () => {
    expect(order(read('m: c y', 'c: a', 'y: a', 'a:'))).toBe('m c y a')
    expect(order(read('m: c y', 'y: a', 'c: a', 'a:'))).toBe('m y c a')
  })

  it('turns a list around that begins with the oldest', () => {
    expect(order(read('a:', 'y: a', 'c: a', 'm: c y'))).toBe('m c y a')
  })

  it('goes by the dates when the list is mixed, but never puts a parent first', () => {
    const mixed = (times: Record<string, number>) =>
      order(read('c: a', 'm: c y', 'a:', 'y: a').map((knot) => ({ ...knot, time: times[knot.id] })))
    expect(mixed({ m: 4, c: 2, y: 3, a: 1 })).toBe('m y c a')
    expect(mixed({ m: 4, c: 3, y: 2, a: 1 })).toBe('m c y a')
    // The clock of `a` was wrong.
    expect(mixed({ m: 4, c: 2, y: 3, a: 9 })).toMatch(/^m . . a$/)
  })
})

describe('the names of the lines', () => {
  it('names a line after the branch at its top, and never after a tag', () => {
    const knots = read('m: c y', 'y: x', 'c: b', 'x: b', 'b:')
    const refs: Record<string, string[]> = { m: ['tag: v2', 'main'], y: ['tag: v1'] }
    const { rows } = arrangeCommits(knots.map((knot) => ({ ...knot, refs: refs[knot.id] })))
    expect(rows.map(({ id, branch }) => [id, branch])).toEqual([
      ['m', 'main'],
      ['y', undefined],
      ['c', 'main'],
      ['x', undefined],
      ['b', 'main'],
    ])
  })
})

describe('where everything goes', () => {
  it('joins the marks of two commits, from the older one up', () => {
    const layout = arrangeCommits(read('m: c y', 'y: a', 'c: a', 'a:'))
    const { low, high } = endsOf(layout, 'm', 'y')
    expect(low[0]).toBeGreaterThan(high[0])
    expect(low[1]).toBeGreaterThan(high[1])
    const branch = endsOf(layout, 'y', 'a')
    expect(branch.high[0]).toBe(low[0])
    expect(branch.low[0]).toBe(high[0])
  })

  it('brings many lanes closer together, and asks for more room only after that', () => {
    const heads = Array.from({ length: 30 }, (_, i) => ({ id: `${i}`, parents: [`root ${i}`] }))
    const roots = heads.map((_, i) => ({ id: `root ${i}`, parents: [] }))
    const layout = arrangeCommits([...heads, ...roots])
    expect(layout.lanes).toBe(30)
    const narrow = placeCommits(layout, { ...sizes, node: () => ({ width: 512, height: 54 }) }, 320)
    expect(narrow.width).toBe(512)
    // Where the rows fit, the drawing is only as wide as the lanes.
    expect(place(arrangeCommits(read('b: a', 'a:'))).width).toBeLessThan(60)
  })

  it('is quick with a long history', () => {
    const knots = Array.from({ length: 50_000 }, (_, i) => ({ id: `${i}`, parents: [`${i + 1}`] }))
    const start = performance.now()
    const layout = arrangeCommits(knots.toReversed(), 200)
    expect(performance.now() - start).toBeLessThan(2000)
    expect(layout.rows[0]?.id).toBe('0')
    expect(layout.left).toBe(49_800)
  })
})
