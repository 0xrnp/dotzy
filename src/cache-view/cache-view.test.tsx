import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import type { Sizes } from '../picture/stage'
import { type CacheFrame, CacheView, type CacheViewProps } from '.'
import { cacheFrames, type Rule, rules } from './cache-view.demo'
import { APP, arrangeCache, BACK, CACHE, FRONT, HEAD, keyOf, STORE, WISH } from './layout'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const frame = (more: Partial<CacheFrame>): CacheFrame => ({ caption: '', slots: [], ...more })
const view = (frames: CacheFrame[], more: Partial<CacheViewProps> = {}) => (
  <CacheView label="Cache" frames={frames} {...more} />
)

afterEach(() => vi.restoreAllMocks())

describe('CacheView', () => {
  const story = [
    frame({ slots: ['a', 'b'], notes: { a: '', b: 'leaves next' } }),
    frame({ slots: ['a', 'b'], asks: 'c', notes: { b: 0 } }),
    frame({ slots: ['a', 'b'], asks: 'c', result: 'miss' }),
    frame({ slots: ['c', 'a'], asks: 'c', result: 'loaded' }),
    frame({ slots: ['a', 'c'], asks: 'a', result: 'hit', marks: { muted: ['c'] } }),
  ]

  it('says what is asked for, what is in the cache, and what has left', () => {
    const { rerender } = render(view(story))
    const at = (step: number) => {
      rerender(view(story, { step }))
      return read()
    }
    expect(at(0)).toEqual(['cache, 2 of 2', 'a', 'b, leaves next'])
    expect(at(1)).toEqual(['app asks for c', 'cache, 2 of 2', 'a', 'b, 0'])
    expect(at(2)[0]).toBe('app asks for c: miss')
    expect(at(3)).toEqual(['app asks for c: miss', 'cache, 2 of 2', 'c', 'a', 'b has left'])
    expect(at(4)).toEqual(['app asks for a: hit', 'cache, 2 of 2', 'a', 'c, ruled out'])
  })

  it('says how long each of them takes', () => {
    const { rerender } = render(view(story, { times: { cache: '1 ms', store: '80 ms' } }))
    expect(read()).toEqual([
      'cache, 2 of 2',
      'a',
      'b, leaves next',
      'cache takes 1 ms',
      'database takes 80 ms',
    ])
    rerender(
      view(story, {
        times: { store: '80 ms' },
        words: { takes: (what, time) => `${time}: ${what}` },
      }),
    )
    expect(read().slice(3)).toEqual(['80 ms: database'])
  })

  it('takes many steps with many keys', () => {
    const slots = Array.from({ length: 500 }, (_, i) => i)
    render(view(Array.from({ length: 2000 }, () => frame({ slots }))))
    expect(read()[0]).toBe('cache, 500 of 500')
  })

  it('lights the way of the question and of the answer', () => {
    const wires = (step: number) => {
      const show = vi.spyOn(Wire.prototype, 'show')
      const { unmount, container } = render(view(story, { step }))
      const found = show.mock.calls.map(([signal]) => signal)
      const past = container.querySelector('[data-head="front"]')?.hasAttribute('data-past')
      show.mockRestore()
      unmount()
      return [...found, ...(past ? ['past'] : [])]
    }
    expect(wires(0)).toEqual(['idle', 'idle'])
    expect(wires(1)).toEqual(['lit', 'idle'])
    expect(wires(2)).toEqual(['lit', 'busy', 'past'])
    expect(wires(3)).toEqual(['lit', 'lit'])
    expect(wires(4)).toEqual(['lit', 'idle'])
  })

  it('brings a new key from the store, and nothing else along the wire', () => {
    const sent: string[] = []
    Object.assign(Element.prototype, {
      animate(this: Element, [first]: Keyframe[]) {
        sent.push(`${this.textContent} ${first?.translate}`)
      },
    })
    const { rerender } = render(view(story, { step: 2 }))
    rerender(view(story, { step: 3 }))
    expect(sent).toHaveLength(1)
    expect(sent[0]).toMatch(/^c /)
    expect(sent[0]).not.toBe('c 0px 0px')
    rerender(view(story, { step: 4 }))
    rerender(view(story, { step: 3 }))
    expect(sent).toHaveLength(1)
    Reflect.deleteProperty(Element.prototype, 'animate')
  })

  it('lets a key fall out only right after the step before', () => {
    const gone = () => container.querySelector('[data-gone]')?.textContent
    const { container, rerender } = render(view(story, { step: 3 }))
    expect(gone()).toBeUndefined()
    rerender(view(story, { step: 2 }))
    expect(gone()).toBeUndefined()
    rerender(view(story, { step: 3 }))
    expect(gone()).toBe('b')
  })

  it('shows empty places, its own words, and only some of a very large cache', () => {
    const words = { app: 'Laden', cache: 'Speicher', empty: 'leer' }
    const { container, rerender } = render(
      view([frame({ slots: [null, 'a'], asks: 'a' })], {
        words: { ...words, asks: (app, key) => `${app} will ${key}`, used: (n) => `${n} belegt` },
      }),
    )
    expect(read()).toEqual(['Laden will a', 'Speicher, 1 belegt', 'leer', 'a'])
    rerender(view([frame({ slots: Array.from({ length: 5000 }, (_, i) => i) })]))
    expect(container.querySelectorAll('.dz-cache-key').length).toBeLessThan(30)
    expect(read()[0]).toBe('cache, 5000 of 5000')
    rerender(view([frame({})]))
    expect(read()).toEqual(['cache, 0 of 0'])
    rerender(view([]))
    expect(container.innerHTML).toBe('')
  })

  it('warns about what a page gets wrong', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      view([
        frame({ slots: ['a', 'a'], notes: { x: '' }, marks: { active: ['y'] }, result: 'miss' }),
        frame({ slots: ['a'], asks: 'b', result: 'hit', notes: { b: '' } }),
      ]),
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'CacheView: frame 0: there is more than one "a", so give each an id of its own.',
      'CacheView: frame 0: in `notes`, key "x" does not exist.',
      'CacheView: frame 0: in `marks`, key "y" does not exist.',
      'CacheView: frame 0: there is a `result`, but nothing `asks`.',
      'CacheView: frame 1: "b" is a hit, but it is not in `slots`.',
    ])
  })
})

describe('arrangeCache', () => {
  const sizes: Sizes = {
    label: () => ({ width: 0, height: 0 }),
    node: (id) => {
      if (id === CACHE) return { width: 180, height: 3 * 46 + 2 * 6 + 14 }
      return id === APP || id === STORE || id === HEAD
        ? { width: 80, height: 22 }
        : { width: 60, height: 46 }
    },
  }
  const keys = new Map([
    ['a', 0],
    ['b', 1],
    ['c', 2],
    ['old', 3],
  ])
  const plan = (room: number, more = {}) =>
    arrangeCache(
      { places: 3, keys, hit: undefined, answers: false, loads: false, ...more },
      sizes,
      room,
    )

  it('goes from left to right with room, and from top to bottom without', () => {
    for (const [room, axis] of [
      [1200, 0],
      [800, 0],
      [340, 1],
    ] as const) {
      const { nodes, paths, width, height } = plan(room)
      const way = [APP, CACHE, STORE].map((id) => nodes.get(id)?.[axis] ?? Number.NaN)
      expect(way).toEqual([...way].sort((a, b) => a - b))
      expect(width).toBeLessThanOrEqual(room)
      for (const [id, [x, y]] of nodes) {
        const size = sizes.node(id)
        expect(x - size.width / 2, id).toBeGreaterThanOrEqual(0)
        expect(x + size.width / 2, id).toBeLessThanOrEqual(width)
        expect(y - size.height / 2, id).toBeGreaterThanOrEqual(0)
        expect(y + size.height / 2, id).toBeLessThanOrEqual(height)
      }
      const long = (key: string) => {
        const [a, b] = [paths.get(key)?.[0], paths.get(key)?.at(-1)]
        return Math.hypot((a?.[0] ?? 0) - (b?.[0] ?? 0), (a?.[1] ?? 0) - (b?.[1] ?? 0))
      }
      if (axis === 0) expect(long(BACK)).toBeGreaterThan(1.5 * long(FRONT))
    }
  })

  it('brings the answer from the place where it was found, and turns the wires around', () => {
    const { nodes, paths } = plan(1200, { hit: 2, answers: true, loads: true })
    const [front, back] = [paths.get(FRONT) ?? [], paths.get(BACK) ?? []]
    expect(front[0]?.[1]).toBeCloseTo(nodes.get(keyOf('c'))?.[1] ?? 0)
    expect(front.at(-1)?.[0]).toBeCloseTo((nodes.get(WISH)?.[0] ?? 0) + 30 + 8)
    expect(back[0]?.[0]).toBeGreaterThan(back.at(-1)?.[0] ?? 0)
  })
})

describe('cacheFrames', () => {
  const gone = (rule: Rule, history: string[], requests: string[]) => {
    const frames = cacheFrames(rule, history, requests)
    return frames.flatMap((one, i) =>
      (frames[i - 1]?.slots ?? []).filter((key) => key !== null && !one.slots.includes(key)),
    )
  }

  it('lets the right one leave by every rule', () => {
    const history = ['tea', 'cup', 'cup', 'pot', 'tea']
    expect(gone('LRU', history, ['jar'])).toEqual(['cup'])
    expect(gone('LFU', history, ['jar'])).toEqual(['pot'])
    expect(gone('FIFO', history, ['jar'])).toEqual(['tea'])
  })

  it('says before each step what will leave next', () => {
    for (const rule of rules) {
      const frames = cacheFrames(rule)
      frames.forEach((one, i) => {
        const before = frames[i - 1]
        const left = before?.slots.find((key) => key !== null && !one.slots.includes(key))
        if (left) expect(before?.notes?.[left]).toContain('leaves next')
      })
      const hits = frames.filter(({ result }) => result === 'hit').length
      expect(frames.at(-1)?.caption).toMatch(new RegExp(`^${hits} of 3 `))
    }
  })
})
