import { describe, expect, it } from 'vitest'
import { partsOf, titleKey, toCell } from './cells'
import { arrangeRegex } from './layout'
import { parseRegex } from './parse'
import { ENGLISH } from './words'

/** Sizes as a browser would find them, near enough. */
function draw(pattern: string, room: number, flags = '') {
  const cell = toCell(parseRegex(pattern, flags).ways, ENGLISH, flags)
  const { shown, links } = partsOf(cell)
  const sizeOf = new Map<string, { width: number; height: number }>()
  for (const one of shown) {
    if (one.kind === 'dot') {
      const size = one.isEnd ? 11 : 5
      sizeOf.set(one.id, { width: size, height: size })
    } else if (one.kind === 'frame')
      sizeOf.set(titleKey(one.id), { width: one.title.length * 8 + 12, height: 18 })
    else {
      const lines = `${one.head ? `${one.head}\n` : ''}${one.text}`.split('\n')
      const widest = Math.max(...lines.map(({ length }) => length))
      sizeOf.set(one.id, { width: Math.min(160, widest * 9 + 22), height: 12 + 21 * lines.length })
    }
  }
  const none = { width: 0, height: 0 }
  const plan = arrangeRegex(
    cell,
    {
      node: (id) => sizeOf.get(id) ?? none,
      label: (key) => {
        const label = links.find((link) => link.key === key)?.label
        return label === undefined
          ? none
          : { width: Math.min(180, String(label).length * 8 + 10), height: 18 }
      },
    },
    room,
  )
  const boxes = shown
    .filter(({ kind }) => kind !== 'frame')
    .map(({ id }) => {
      const [x, y] = plan.nodes.get(id) ?? [Number.NaN, Number.NaN]
      const { width, height } = sizeOf.get(id) ?? none
      return {
        id,
        left: x - width / 2,
        right: x + width / 2,
        top: y - height / 2,
        end: y + height / 2,
      }
    })
  return { shown, links, plan, boxes }
}

const PATTERNS = [
  '',
  'abc',
  'a|bc|def|',
  String.raw`^(?<year>\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>\d{2})$`,
  String.raw`\b[\w.+-]+@(?:[a-z\d-]+\.)+[a-z]{2,}\b`,
  '(?:ab*?c+|(x{2,4}y)?|(?=z)\\1)*',
  '((a|b)+?|(c|(d|e){2,}f)*g){3}(?<!h|i)',
  '(?:(?:(?:a?b)*c|d)+e|f)?'.repeat(4),
]

describe('arrangeRegex', () => {
  it('keeps boxes apart and wires off them, in any room', () => {
    const wrong: string[] = []
    for (const pattern of PATTERNS)
      for (const room of [0, 320, 700, 1400]) {
        const { boxes, plan, links } = draw(pattern, room)
        const say = (what: string) => wrong.push(`${pattern} at ${room}: ${what}`)
        boxes.forEach((one, i) => {
          if (!(one.left >= 0 && one.top >= 0 && one.right <= plan.width && one.end <= plan.height))
            say(`${one.id} is outside`)
          for (const other of boxes.slice(i + 1))
            if (
              one.left < other.right &&
              other.left < one.right &&
              one.top < other.end &&
              other.top < one.end
            )
              say(`${one.id} is on ${other.id}`)
        })
        for (const { key, from, to } of links) {
          const path = plan.paths.get(key)
          if (!path) say(`${key} has no way`)
          for (const [x, y] of path ?? []) {
            if (!(x >= 0 && y >= 0 && x <= plan.width && y <= plan.height)) say(`${key} is outside`)
            const hit = boxes.find(
              ({ left, right, top, end }) => x > left && x < right && y > top && y < end,
            )
            if (hit) say(`${key} from ${from} to ${to} runs through ${hit.id}`)
          }
        }
        expect(plan.paths.size).toBe(links.length)
      }
    expect(wrong.slice(0, 5)).toEqual([])
  })

  it('goes on in the next line when the row is full, and stays inside of its box', () => {
    const [wide, phone] = [1400, 320].map((room) => draw(PATTERNS[4] ?? '', room))
    const lines = (one: typeof wide) =>
      new Set(['first', 'last'].map((id) => one?.plan.nodes.get(id)?.[1])).size
    expect(lines(wide)).toBe(1)
    expect(lines(phone)).toBe(2)
    expect(phone?.plan.width).toBe(320)
  })

  it('draws deep and long patterns in a moment', () => {
    const start = performance.now()
    const deep = draw(`${'(?:a|('.repeat(25)}b${')*)+'.repeat(25)}`, 320)
    expect(deep.plan.paths.size).toBe(deep.links.length)
    const long = draw('a.'.repeat(1000), 320)
    expect(long.plan.width).toBe(320)
    expect(performance.now() - start).toBeLessThan(1500)
  })
})
