import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import type { Sizes } from '../picture/stage'
import { type QueueFrame, QueueView, type QueueViewProps } from '.'
import { arrangeQueue, DEAD, headKey, itemKey, nameKey, noteKey, QUEUE, slotKey } from './layout'
import { retryFrames, rushFrames } from './queue-view.demo'
import { routesOf, spotsOf, wireKey } from './spots'
import { detour } from './travel'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const frame = (more: Partial<QueueFrame>): QueueFrame => ({ caption: '', queue: [], ...more })
const view = (frames: QueueFrame[], more: Partial<QueueViewProps> = {}) => (
  <QueueView
    label="Queue"
    producers={['shop']}
    workers={['ann', 'bo']}
    limit={2}
    frames={frames}
    {...more}
  />
)
/** What each wire shows, in the order of the wires: in, out, back, dead. */
const signals = (frames: QueueFrame[], step: number) => {
  const show = vi.spyOn(Wire.prototype, 'show')
  const { unmount } = render(view(frames, { step }))
  const found = show.mock.calls.map(([signal]) => signal)
  show.mockRestore()
  unmount()
  return found
}

afterEach(() => vi.restoreAllMocks())

describe('QueueView', () => {
  it('says who has what, what waits, and that the queue is full', () => {
    render(
      view([
        frame({
          queue: [2, 3],
          holds: { shop: 4, ann: 1 },
          dead: ['old'],
          marks: { active: [4], wrong: [1], done: ['bo'] },
          notes: { ann: 'try 2 of 3', bo: '' },
        }),
      ]),
    )
    expect(read()).toEqual([
      'shop: 4, active, has to wait',
      'ann: 1, wrong, try 2 of 3',
      'bo, done: free',
      'queue, 2 of 2, full: 2; 3',
      'dead letters: old',
    ])
  })

  it('shows its own words, and the caption only without a player', () => {
    render(
      view([frame({ caption: 'Leer.', queue: [1] })], {
        limit: undefined,
        words: { queue: 'Schlange', free: 'frei', waiting: (count) => `${count} warten` },
      }),
    )
    expect(read()).toEqual(['shop: frei', 'ann: frei', 'bo: frei', 'Schlange, 1 warten: 1'])
    expect(screen.getByText('Leer.')).toBeTruthy()
  })

  it('lights the wire that an item has just run along, and strains the one that is blocked', () => {
    const story = [
      frame({ queue: [1], holds: { shop: 2 } }),
      frame({ queue: [1, 2], holds: { shop: 3 } }),
      frame({ queue: [1, 2], holds: { shop: 3 } }),
      frame({ queue: [2], holds: { shop: 3, bo: 1 } }),
      frame({ queue: [2, 1], holds: { shop: 3 } }),
      frame({ queue: [1], holds: { shop: 3, ann: 2 } }),
      frame({ queue: [1], holds: { shop: 3 }, dead: [2] }),
    ]
    const idle = 'idle'
    expect(signals(story, 0)).toEqual([idle, idle, idle, idle, idle])
    expect(signals(story, 1)).toEqual(['lit', idle, idle, idle, idle])
    expect(signals(story, 2)).toEqual(['strained', idle, idle, idle, idle])
    expect(signals(story, 3)).toEqual([idle, idle, 'lit', idle, idle])
    expect(signals(story, 4)).toEqual(['strained', idle, idle, 'lit', idle])
    expect(signals(story, 5)).toEqual([idle, 'lit', idle, idle, idle])
    expect(signals(story, 6)).toEqual([idle, idle, idle, idle, 'down'])
    const home = [frame({ queue: [1] }), frame({ holds: { shop: 1 } })]
    expect(signals(home, 1)).toEqual([idle, idle, idle])
  })

  it('sends an item along the wire, and lets the others move up', () => {
    const sent: string[] = []
    Object.assign(Element.prototype, {
      animate(this: Element) {
        sent.push(this.textContent ?? '')
      },
    })
    const story = [
      frame({ queue: [1, 2], holds: { shop: 3 } }),
      frame({ queue: [2], holds: { shop: 3, ann: 1 } }),
    ]
    const { rerender } = render(view(story))
    rerender(view(story, { step: 1 }))
    expect(sent).toEqual(['1'])
    rerender(view(story))
    expect(sent).toEqual(['1', '1'])
    rerender(view(story, { className: 'mine' }))
    expect(sent).toHaveLength(2)
    Reflect.deleteProperty(Element.prototype, 'animate')
  })

  it('draws only some of a very long queue, and says how many more there are', () => {
    const queue = Array.from({ length: 20_000 }, (_, i) => i)
    const { container } = render(view([frame({ queue })], { limit: undefined }))
    expect(container.querySelectorAll('.dz-queue-item')).toHaveLength(24)
    expect(screen.getByText('19976 more')).toBeTruthy()
    expect(read().at(-1)).toMatch(/^queue, 20000 waiting: 0; 1; .*; 23; 19976 more$/)
  })

  it('takes many steps with many items', () => {
    const queue = Array.from({ length: 500 }, (_, i) => i)
    render(view(Array.from({ length: 2000 }, () => frame({ queue }))))
    expect(read().at(-1)).toMatch(/^queue, 500 of 2, full/)
  })

  it('has no limit when the limit is not a number', () => {
    const { container } = render(
      view([frame({ queue: [1, 2], holds: { shop: 3 } })], { limit: Number.NaN }),
    )
    expect(read()).toEqual(['shop: 3', 'ann: free', 'bo: free', 'queue, 2 waiting: 1; 2'])
    expect(container.textContent).not.toContain('NaN')
    expect(container.querySelector('.dz-queue-open')).toBeTruthy()
  })

  it('warns about what a page gets wrong, and still draws the rest', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      view([
        frame({
          queue: [1, 2, 1],
          holds: { cat: 9, ann: 2 },
          marks: { active: [7] },
          notes: { dog: '' },
        }),
      ]),
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'QueueView: frame 0: there is more than one "2", so give each an id of its own.',
      'QueueView: frame 0: there is more than one "1", so give each an id of its own.',
      'QueueView: frame 0: in `holds`, producer or worker "cat" does not exist.',
      'QueueView: frame 0: in `notes`, producer or worker "dog" does not exist.',
      'QueueView: frame 0: in `marks`, name "7" does not exist.',
      'QueueView: frame 0: 3 items wait, but the limit is 2.',
    ])
    expect(read()).toHaveLength(4)
  })

  it('draws nothing without frames, and works without producers or workers', () => {
    const { container, rerender } = render(view([]))
    expect(container.innerHTML).toBe('')
    rerender(view([frame({})], { producers: [], workers: [] }))
    expect(read()).toEqual(['queue, 0 of 2'])
  })
})

describe('the way of an item', () => {
  const way = (before: Partial<QueueFrame>, now: Partial<QueueFrame>) =>
    routesOf(spotsOf(frame(before)), spotsOf(frame(now)), new Set(['shop'])).get('1')

  it('goes along the wires, also backwards and through a queue in one step', () => {
    const [shop, ann] = [{ holds: { shop: 1 } }, { holds: { ann: 1 } }]
    expect(way(shop, { queue: [1] })).toEqual({ wires: ['in shop'], reversed: false })
    expect(way({ queue: [1] }, shop)).toEqual({ wires: ['in shop'], reversed: true })
    expect(way(shop, ann)).toEqual({ wires: ['in shop', 'out ann'], reversed: false })
    expect(way({ queue: [1] }, ann)?.wires).toEqual(['out ann'])
    expect(way(ann, { queue: [1] })?.wires).toEqual(['back ann'])
    expect(way(ann, { dead: [1] })?.wires).toEqual(['dead ann'])
    expect(way({ queue: [2, 1] }, { queue: [1] })).toBeUndefined()
    expect(way({}, { queue: [1] })).toBeUndefined()
  })

  it('leaves the straight line in the middle, and never at its ends', () => {
    const around = detour(
      [0, 0],
      [
        [0, 0],
        [0, 50],
        [100, 50],
      ],
      [100, 0],
    )
    expect(around[0]).toEqual([0, 0])
    expect(around.at(-1)?.map(Math.round)).toEqual([0, 0])
    expect(Math.max(...around.map(([, y]) => y))).toBeCloseTo(50, 0)
  })
})

describe('arrangeQueue', () => {
  const sizes: Sizes = {
    label: () => ({ width: 0, height: 0 }),
    node: (id) => {
      if (id === QUEUE) return { width: 4 * 46 + 3 * 6 + 14, height: 60 }
      if (id === DEAD) return { width: 60, height: 60 }
      if (id === noteKey('ann')) return { width: 100, height: 20 }
      return id.startsWith('head') ? { width: 90, height: 22 } : { width: 70, height: 20 }
    },
  }
  const plan = (room: number, more = {}) =>
    arrangeQueue(
      {
        producers: ['shop'],
        workers: ['ann', 'bo'],
        places: { queue: 4, dead: 1 },
        items: spotsOf(frame({ queue: [1, 2], holds: { shop: 3, bo: 4 }, dead: [5] })),
        back: new Set(['ann', 'bo']),
        dead: new Set(['ann', 'bo']),
        ...more,
      },
      sizes,
      room,
    )
  const boxes = ({ nodes }: ReturnType<typeof plan>) =>
    [QUEUE, DEAD, headKey(QUEUE), headKey(DEAD)]
      .concat(noteKey('ann'), ['shop', 'ann', 'bo'].map(nameKey))
      .map((id) => ({ id, at: nodes.get(id) ?? [0, 0], ...sizes.node(id) }))

  it('goes from left to right with room, from top to bottom without, and nothing overlaps', () => {
    for (const room of [1200, 900, 340]) {
      const drawn = plan(room)
      const [shop, queue, ann] = [slotKey('shop'), QUEUE, slotKey('ann')].map(
        (id) => drawn.nodes.get(id) ?? [0, 0],
      )
      const axis = room > 700 ? 0 : 1
      expect(shop?.[axis]).toBeLessThan(queue?.[axis] ?? 0)
      expect(queue?.[axis]).toBeLessThan(ann?.[axis] ?? 0)
      expect(drawn.width).toBeLessThanOrEqual(room)
      const all = boxes(drawn)
      for (const [i, a] of all.entries()) {
        expect(a.at[0] - a.width / 2).toBeGreaterThanOrEqual(0)
        expect(a.at[0] + a.width / 2).toBeLessThanOrEqual(drawn.width)
        expect(a.at[1] - a.height / 2).toBeGreaterThanOrEqual(0)
        expect(a.at[1] + a.height / 2).toBeLessThanOrEqual(drawn.height)
        for (const b of all.slice(i + 1)) {
          const apart =
            Math.abs(a.at[0] - b.at[0]) >= (a.width + b.width) / 2 ||
            Math.abs(a.at[1] - b.at[1]) >= (a.height + b.height) / 2
          expect(apart, `${a.id} and ${b.id} at ${room}`).toBe(true)
        }
      }
    }
  })

  it('keeps the name of the queue clear of the wire that comes in', () => {
    for (const room of [1200, 340]) {
      const { nodes, paths } = plan(room)
      const [x, y] = nodes.get(headKey(QUEUE)) ?? [0, 0]
      const near = (paths.get(wireKey('in', 'shop')) ?? []).filter(
        ([px, py]) => Math.abs(px - x) < 45 + 4 && Math.abs(py - y) < 11 + 4,
      )
      expect(near).toEqual([])
    }
  })

  it('puts the one that leaves next at the end where the workers are', () => {
    const { nodes, paths } = plan(1200)
    const x = (item: string) => nodes.get(itemKey(item))?.[0] ?? 0
    expect(x('1') - x('2')).toBe(52)
    expect(nodes.get(itemKey('3'))).toEqual(nodes.get(slotKey('shop')))
    expect(nodes.get(itemKey('4'))).toEqual(nodes.get(slotKey('bo')))
    expect(x('5')).toBe(nodes.get(DEAD)?.[0])
    expect(paths.get(wireKey('out', 'bo'))?.[0]?.[0]).toBeGreaterThan(x('1'))
  })

  it('keeps every wire inside the drawing', () => {
    for (const [room, producers] of [
      [1200, ['shop']],
      [900, []],
      [340, ['shop']],
      [340, []],
    ] as const) {
      const { paths, width, height } = plan(room, { producers })
      for (const [key, path] of paths)
        for (const [x, y] of path) {
          expect(x, `${key} at ${room}`).toBeGreaterThanOrEqual(0)
          expect(x, `${key} at ${room}`).toBeLessThanOrEqual(width)
          expect(y, `${key} at ${room}`).toBeGreaterThanOrEqual(0)
          expect(y, `${key} at ${room}`).toBeLessThanOrEqual(height)
        }
    }
  })
})

describe('the stories of the demo', () => {
  const itemsOf = (one: QueueFrame) => [...spotsOf(one).keys()].map(Number)

  it.each([2, 4, 7])('a rush, with room for %i', (limit) => {
    const frames = rushFrames(limit)
    frames.forEach((one, i) => {
      expect(one.queue.length).toBeLessThanOrEqual(limit)
      expect(one.queue).toEqual([...one.queue].sort((a, b) => Number(a) - Number(b)))
      const before = frames[i - 1]
      // Only the photo that worker 1 has finished may disappear.
      if (before)
        for (const photo of itemsOf(before))
          if (!itemsOf(one).includes(photo)) expect(photo).toBe(1)
    })
    expect(frames.filter(({ caption }) => caption.includes('back pressure'))).toHaveLength(1)
    expect(frames.at(-1)?.queue).toHaveLength(limit)
  })

  it.each([1, 2, 3, 5])('a photo that fails, with %i tries', (tries) => {
    const frames = retryFrames(tries)
    const failures = frames.filter(
      ({ marks, holds }) => marks?.wrong?.includes(1) && holds?.['worker 1'] === 1,
    )
    expect(failures).toHaveLength(tries)
    for (const one of frames) expect(itemsOf(one)).toContain(1)
    expect(frames.at(-1)?.dead).toEqual([1])
  })
})
