import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import type { Sizes } from '../picture/stage'
import { type MemoryFrame, MemoryView, type MemoryViewProps } from '.'
import { arrangeMemory, headKey, type MemoryShape } from './layout'
import { stories } from './memory-view.demo'
import { nameWires } from './pointers'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const main = (...vars: [name: string, to?: string | null | undefined, value?: string][]) => ({
  name: 'main',
  vars: vars.map(([name, to, value]) => ({ name, to, value })),
})
const frame = (more: Partial<MemoryFrame>): MemoryFrame => ({ caption: '', stack: [], ...more })
const view = (frames: MemoryFrame[], more: Partial<MemoryViewProps> = {}) => (
  <MemoryView label="Memory" frames={frames} {...more} />
)
const signals = (frames: MemoryFrame[], step: number) => {
  const show = vi.spyOn(Wire.prototype, 'show')
  const { unmount } = render(view(frames, { step }))
  const found = show.mock.calls.map(([signal]) => signal)
  show.mockRestore()
  unmount()
  return found
}

afterEach(() => vi.restoreAllMocks())

describe('MemoryView', () => {
  it('says what every variable holds and where it points', () => {
    render(
      view(
        [
          frame({
            stack: [
              main(['a', 'b1', 'len 3'], ['b', null], ['c', 'gone'], ['d', undefined, '7']),
              { name: 'show', vars: [{ name: 'it', to: 'main.a' }] },
            ],
            heap: [
              { id: 'b1', label: 'String', fields: [{ name: 'bytes', value: 'tea' }] },
              { id: 'gone', freed: true },
            ],
            marks: { active: ['main.d'], wrong: ['gone'] },
          }),
        ],
        { words: { nothing: 'nil' } },
      ),
    )
    expect(read()).toEqual([
      'stack, main: a len 3, points to b1; b nil; c points to gone, which is freed; d 7, active',
      'stack, show: it points to main.a',
      'heap, String (b1): bytes tea',
      'heap, gone, freed, wrong',
    ])
  })

  it('lights a new pointer, breaks one that dangles, and lets the others flow', () => {
    const heap = [{ id: 'x' }, { id: 'y' }]
    const story = [
      frame({ stack: [main(['a', 'x'])], heap }),
      frame({ stack: [main(['a', 'x'], ['b', 'y'])], heap }),
      frame({ stack: [main(['a', 'y'], ['b', 'y'])], heap }),
      frame({
        stack: [main(['a', 'y'], ['b', 'x'])],
        heap: [{ id: 'x', freed: true }, { id: 'y' }],
      }),
    ]
    expect(signals(story, 0)).toEqual(['live'])
    expect(signals(story, 1)).toEqual(['live', 'lit'])
    expect(signals(story, 2)).toEqual(['lit', 'live'])
    expect(signals(story, 3)).toEqual(['live', 'failed'])
  })

  it('fades what is gone, but only when the step before was seen', () => {
    const story = [
      frame({ stack: [main(), { name: 'f' }], heap: [{ id: 'x' }] }),
      frame({ stack: [main()], heap: [] }),
    ]
    const { container, rerender } = render(view(story, { step: 1 }))
    const gone = () => [...container.querySelectorAll('[data-gone]')].map((box) => box.textContent)
    expect(gone()).toEqual([])
    rerender(view(story, { step: 0 }))
    rerender(view(story, { step: 1 }))
    expect(gone()).toEqual(['f', 'x'])
    expect(read()).toEqual(['stack, main'])
  })

  it('warns about what a page gets wrong, and survives circles and nothing at all', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { container, rerender } = render(
      view([
        frame({
          stack: [main(['a', 'nowhere']), { name: 'main' }],
          heap: [{ id: 'x', fields: [{ name: 'next', to: 'x' }, { name: 'next' }] }],
          marks: { active: ['main.z'] },
        }),
      ]),
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'MemoryView: frame 0: there is more than one "main", so give each an id of its own.',
      'MemoryView: frame 0: there is more than one "x.next", so give each an id of its own.',
      'MemoryView: frame 0: in `to`, block or variable "nowhere" does not exist.',
      'MemoryView: frame 0: in `marks`, block or variable "main.z" does not exist.',
    ])
    warn.mockClear()
    rerender(
      view([frame({ stack: [main()], heap: [{ id: 'x', fields: [{ name: 'me', to: 'x' }] }] })]),
    )
    expect(warn).not.toHaveBeenCalled()
    expect(read()).toEqual(['stack, main', 'heap, x: me points to x'])
    rerender(view([frame({})]))
    expect(screen.queryAllByRole('listitem')).toEqual([])
    rerender(view([]))
    expect(container.innerHTML).toBe('')
  })

  it('knows two calls of the same function by their ids', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const stack = [1, 2].map((n) => ({ id: `f${n}`, name: 'f', vars: [{ name: 'n', value: n }] }))
    render(view([frame({ stack })]))
    expect(read()).toEqual(['stack, f (f1): n 1', 'stack, f (f2): n 2'])
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('nameWires', () => {
  const [a, b, c] = ['a', 'b', 'c'].map((from) => (to: string) => ({ from, to }))
  const names = (...steps: Parameters<typeof nameWires>[0]) => nameWires(steps)

  it('hands the wire on when one variable gives its pointer to another', () => {
    if (!a || !b || !c) throw new Error('no cells')
    const own = names([a('x')]).get('a')
    expect(names([a('x')], [b('x')]).get('b')).toBe(own)
    expect(names([a('x')], [a('y')]).get('a')).toBe(own)
    // A copy is a second pointer, and the first one keeps its wire.
    const copy = names([a('x')], [a('x'), b('x')])
    expect(copy.get('a')).toBe(own)
    expect(copy.get('b')).not.toBe(own)
    const later = names([a('x')], [a('x'), b('x')], [b('x')], [b('x'), c('x')])
    expect(later.get('b')).toBe(copy.get('b'))
    expect(new Set(later.values()).size).toBe(2)
    // One that has a wire of its own leaves the free one to a variable without any.
    const before = [a('x'), c('y')]
    expect(names(before, [a('y'), b('y')]).get('b')).toBe(names(before).get('c'))
  })
})

describe('arrangeMemory', () => {
  const sizes: Sizes = {
    label: () => ({ width: 0, height: 0 }),
    node: (id) => ({ width: id === headKey('heap') ? 120 : 150, height: 22 }),
  }
  const pointer = (key: string, from: string, row: number, to: string, toRow?: number) => ({
    key,
    from: { box: from, row },
    to: { box: to, row: toRow },
  })
  const shape: MemoryShape = {
    stack: [
      { key: 'main', room: 2 },
      { key: 'f', room: 1 },
    ],
    heap: [
      { key: 'x', room: 3 },
      { key: 'y', room: 2 },
    ],
    pointers: [
      pointer('across', 'main', 0, 'x'),
      pointer('back', 'x', 0, 'f', 0),
      pointer('up', 'f', 0, 'main', 1),
      pointer('blocks', 'y', 1, 'x'),
    ],
    deepest: { boxes: 3, rows: 5 },
  }

  it('puts the heap beside the stack with room, and below it without', () => {
    const [wide, narrow] = [900, 340].map((room) => arrangeMemory(shape, sizes, room))
    const at = (plan: typeof wide, id: string) => plan?.nodes.get(id) ?? [0, 0]
    expect(at(wide, 'main')[1]).toBe(at(wide, 'x')[1])
    expect(at(wide, 'x')[0]).toBeGreaterThan(at(wide, 'main')[0] + 150)
    expect(at(narrow, 'x')[1]).toBeGreaterThan(at(narrow, 'f')[1])
    expect(at(narrow, 'x')[0] - 60).toBe(at(narrow, 'main')[0] - 75)
  })

  it('leads every wire from its row to its target, inside the drawing', () => {
    for (const room of [900, 340]) {
      const { nodes, paths, width, height } = arrangeMemory(shape, sizes, room)
      expect(width).toBeLessThanOrEqual(room)
      const top = (box: string) => (nodes.get(box)?.[1] ?? 0) - 14
      const [up, blocks, across] = ['up', 'blocks', 'across'].map((key) => paths.get(key) ?? [])
      expect(across?.[0]?.[1]).toBe(top('main') + 28 + 14)
      expect(Math.abs((across?.at(-1)?.[1] ?? 0) - top('x') - 14)).toBeLessThan(6)
      expect(up?.[0]?.[1]).toBe(top('f') + 28 + 14)
      expect(Math.abs((up?.at(-1)?.[1] ?? 0) - top('main') - 28 - 42)).toBeLessThan(6)
      expect(blocks?.[0]?.[1]).toBe(top('y') + 28 + 42)
      for (const path of paths.values())
        for (const [x, y] of path) {
          expect(x).toBeGreaterThanOrEqual(0)
          expect(x).toBeLessThanOrEqual(width)
          expect(y).toBeLessThanOrEqual(height)
        }
    }
  })

  const columns = ({ nodes }: ReturnType<typeof arrangeMemory>) =>
    (nodes.get('y')?.[1] ?? 0) - (nodes.get('x')?.[1] ?? 0)

  it('keeps its size, and the places of the blocks, when the stack is shorter', () => {
    const less = { ...shape, stack: shape.stack.slice(0, 1), pointers: [] }
    expect(columns(arrangeMemory(shape, sizes, 900))).toBe(28 + 3 * 28 + 6 + 14)
    for (const room of [900, 340]) {
      const [full, short] = [shape, less].map((one) => arrangeMemory(one, sizes, room))
      expect(short?.height).toBe(full?.height)
      expect(short?.nodes.get('y')).toEqual(full?.nodes.get('y'))
    }
  })
})

describe('the programs of the demo', () => {
  const points = ({ stack }: MemoryFrame, to: string) =>
    stack.flatMap(({ vars = [] }) => vars.filter((one) => one.to === to).map(({ name }) => name))
  const isFreed = (one: MemoryFrame, id: string) =>
    !one.heap?.some((block) => block.id === id && !block.freed)

  it('points at lines that exist and have code', () => {
    for (const { code, frames } of Object.values(stories))
      for (const { line } of frames) expect(code.split('\n')[line - 1]?.trim()).toBeTruthy()
  })

  it('Rust has one owner at a time, and never a pointer to freed memory', () => {
    for (const one of stories.rust.frames) {
      expect(points(one, 'text')).toHaveLength(isFreed(one, 'text') ? 0 : 1)
    }
  })

  it('Go frees only what nothing points at', () => {
    const { frames } = stories.go
    frames.forEach((one, i) => {
      if (isFreed(one, 'n')) expect(points(one, 'n')).toEqual([])
      if (i > 1 && isFreed(one, 'n')) expect(points(frames[i - 1] ?? one, 'n')).toEqual([])
    })
  })

  it('C leaves pointers to what is freed', () => {
    const freed = stories.c.frames.filter((one) => isFreed(one, 'block'))
    expect(freed.map((one) => points(one, 'block'))).toEqual([['a', 'b'], ['b'], ['b']])
  })
})
