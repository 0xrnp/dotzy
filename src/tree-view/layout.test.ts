import { describe, expect, it } from 'vitest'
import { arrangeTree, LOOSE, TIGHT, type Twig } from './layout'

/** `a(b(d,e),c)` as twigs. */
function parse(text: string): Twig[] {
  const twigs: Twig[] = []
  const parents: string[] = []
  for (const token of text.match(/[a-z0-9]+|[(),]/g) ?? []) {
    if (token === '(') parents.push(twigs.at(-1)?.id ?? '')
    else if (token === ')') parents.pop()
    else if (token !== ',') twigs.push({ id: token, parent: parents.at(-1) ?? null, side: null })
  }
  return twigs
}
const sized = (width: (id: string) => number) => ({
  node: (id: string) => ({ width: width(id), height: 40 }),
  label: () => ({ width: 0, height: 0 }),
})

/** A tree with no order in it, the same for the same seed. */
function wild(seed: number, count: number): Twig[] {
  let state = seed
  const random = (below: number) => {
    state = (state * 48271) % 2147483647
    return state % below
  }
  const parent = new Map<number, number>()
  for (let i = 1; i < count; i++) parent.set(i, random(i))
  const twigs: Twig[] = []
  const visit = (i: number) => {
    twigs.push({ id: String(i), parent: i === 0 ? null : String(parent.get(i)), side: null })
    for (let j = 1; j < count; j++) if (parent.get(j) === i) visit(j)
  }
  visit(0)
  return twigs
}

describe('arrangeTree', () => {
  it('never lets two nodes overlap, whatever their widths', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const twigs = wild(seed, 24)
      const width = (id: string) => 20 + ((Number(id) * 37) % 90)
      const { nodes, width: total } = arrangeTree(twigs, 0, sized(width), 0)
      twigs.forEach(({ id }, i) => {
        const [x, y] = nodes.get(id) ?? [0, 0]
        expect(x - width(id) / 2).toBeGreaterThanOrEqual(0)
        expect(x + width(id) / 2).toBeLessThanOrEqual(total)
        for (const other of twigs.slice(i + 1)) {
          const [ox, oy] = nodes.get(other.id) ?? [0, 0]
          if (oy !== y) continue
          const apart = Math.abs(ox - x) - (width(id) + width(other.id)) / 2
          expect(apart).toBeGreaterThanOrEqual(TIGHT - 0.001)
        }
      })
    }
  })

  it('puts a parent in the middle above its children, and the same tree in the same shape', () => {
    const { nodes } = arrangeTree(
      parse('a(b(d,e),c(f,g))'),
      0,
      sized(() => 40),
      600,
    )
    const x = (id: string) => nodes.get(id)?.[0] ?? 0
    expect(x('a')).toBe(300)
    expect(x('b') + x('c')).toBeCloseTo(2 * x('a'))
    expect(x('d') + x('e')).toBeCloseTo(2 * x('b'))
    expect(x('e') - x('d')).toBeCloseTo(x('g') - x('f'))
  })

  it('stands an only child of a binary node to its side', () => {
    const one = (side: 'left' | 'right') => {
      const twigs: Twig[] = [
        { id: 'a', parent: null, side: null },
        { id: 'b', parent: 'a', side },
      ]
      const { nodes } = arrangeTree(
        twigs,
        0,
        sized(() => 40),
        300,
      )
      return (nodes.get('b')?.[0] ?? 0) - (nodes.get('a')?.[0] ?? 0)
    }
    expect(one('left')).toBeLessThan(-20)
    expect(one('right')).toBe(-one('left'))
  })

  it('keeps room for levels that come later, and can be spread out', () => {
    const sizes = sized(() => 40)
    const now = arrangeTree(parse('a(b)'), 4, sizes, 300)
    expect(now.height).toBe(arrangeTree(parse('a(b(c(d)))'), 0, sizes, 300).height)
    const wide = arrangeTree(parse('a(b,c)'), 0, sizes, 0, LOOSE)
    expect(wide.width).toBe(arrangeTree(parse('a(b,c)'), 0, sizes, 0).width + LOOSE - TIGHT)
    expect(arrangeTree([], 2, sizes, 300).height).toBeGreaterThan(40)
  })
})
