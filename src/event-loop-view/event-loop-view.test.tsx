import { runInNewContext } from 'node:vm'
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Wire } from '../engine/wire'
import { type Sizes, Stage } from '../picture/stage'
import { type EventLoopFrame, EventLoopView, type EventLoopViewProps } from '.'
import { code, frames as story } from './event-loop-view.demo'
import { arrangeLoop, headKey, itemKey, type LoopShape } from './layout'
import { type Area, routesOf, WAYS } from './ways'

const read = () => screen.getAllByRole('listitem').map((item) => item.textContent)
const frame = (more: Partial<EventLoopFrame>): EventLoopFrame => ({
  caption: '',
  stack: [],
  ...more,
})
const view = (frames: EventLoopFrame[], more: Partial<EventLoopViewProps> = {}) => (
  <EventLoopView label="Loop" frames={frames} {...more} />
)
const lit = (frames: readonly EventLoopFrame[], step: number) => {
  const show = vi.spyOn(Wire.prototype, 'show')
  const { unmount } = render(view([...frames], { step }))
  const found = show.mock.calls.flatMap(([signal], i) => (signal === 'lit' ? [WAYS[i]?.key] : []))
  show.mockRestore()
  unmount()
  return found
}

afterEach(() => vi.restoreAllMocks())

describe('EventLoopView', () => {
  it('says what is where, in the order in which it runs', () => {
    const one = frame({
      stack: ['main', 'log'],
      microtasks: ['a', 'b'],
      waiting: ['timer'],
      output: ['x', 1],
      marks: { active: ['a'] },
    })
    const { rerender } = render(view([one]))
    expect(read()).toEqual([
      'call stack: main; log',
      'microtasks: a, active; b',
      'tasks: empty',
      'waits elsewhere: timer',
      'printed: x, 1',
    ])
    rerender(view([frame({})], { words: { stack: 'Stapel', empty: 'leer' } }))
    expect(read()).toEqual([
      'Stapel: leer',
      'microtasks: leer',
      'tasks: leer',
      'waits elsewhere: leer',
    ])
    rerender(view([]))
    expect(screen.queryByRole('figure')).toBeNull()
  })

  it('shows as running only what was called last', () => {
    const { container } = render(view([frame({ stack: ['main', 'log'], tasks: ['x'] })]))
    const running = [...container.querySelectorAll('[data-running]')].map((one) => one.textContent)
    expect(running).toEqual(['log'])
  })

  it('keeps in view what runs, or what the step is about', () => {
    const show = vi.spyOn(Stage.prototype, 'show')
    const focus = (more: Partial<EventLoopFrame>) => {
      const { unmount } = render(view([frame({ tasks: ['x', 'y'], ...more })]))
      unmount()
      return show.mock.lastCall?.[0].focus
    }
    expect(focus({ stack: ['main', 'log'] })).toEqual([itemKey('log')])
    expect(focus({ stack: ['main'], marks: { active: ['y'] } })).toEqual([itemKey('y')])
    expect(focus({ stack: ['main'], marks: { done: ['y'] } })).toEqual([itemKey('main')])
    expect(focus({})).toEqual([])
  })

  it('lights the wire along which a callback has just come', () => {
    expect(story.map((_, i) => lit(story, i))).toEqual([
      [],
      ['hand over'],
      ['add microtask'],
      ['add task'],
      ['run microtask'],
      ['add microtask'],
      ['run microtask'],
      ['run task'],
      [],
    ])
  })

  it('lights nothing when a callback goes against the direction of its wire', () => {
    expect(lit([frame({ tasks: ['x'] }), frame({ waiting: ['x'] })], 1)).toEqual([])
  })

  it('sends callbacks along the wires, but not what is only called', () => {
    const sent: string[] = []
    Object.assign(Element.prototype, {
      animate(this: Element) {
        sent.push(this.textContent ?? '')
      },
    })
    const steps = [
      frame({ stack: ['main'] }),
      frame({ stack: ['main', 'log'], waiting: ['timer'] }),
      frame({ stack: [], tasks: ['timer', 'click'] }),
    ]
    const { rerender } = render(view(steps))
    rerender(view(steps, { step: 1 }))
    expect(sent.splice(0)).toEqual(['timer'])
    rerender(view(steps, { step: 2 }))
    expect(sent.splice(0)).toEqual(['timer', 'click'])
    rerender(view(steps, { step: 1 }))
    expect(sent).toEqual(['timer'])
    Reflect.deleteProperty(Element.prototype, 'animate')
  })

  it('warns about what a page gets wrong, and draws only some of very many', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const tasks = Array.from({ length: 3000 }, (_, i) => `t${i}`)
    const stack = Array.from({ length: 500 }, (_, i) => `f${i}`)
    const { container } = render(
      view([frame({ stack, tasks, microtasks: ['t0'], marks: { wrong: ['x'] } })]),
    )
    expect(warn.mock.calls.map(([text]) => text)).toEqual([
      'EventLoopView: frame 0: there is more than one "t0", so give each an id of its own.',
      'EventLoopView: frame 0: in `marks`, function "x" does not exist.',
    ])
    expect(container.querySelectorAll('.dz-loop-item').length).toBeLessThan(20)
    expect(container.querySelector('[data-running]')?.textContent).toBe('f499')
    expect(read()[2]).toMatch(/^tasks: t0; .*; t7; 2992 more$/)
  })
})

describe('routesOf', () => {
  const way = (from: Area | null, to: Area) =>
    routesOf(new Map(from ? [['f', from]] : []), new Map([['f', to]])).get('f')

  it('knows where something new comes from', () => {
    expect(way(null, 'waiting')).toEqual({ wires: ['hand over'], from: 'stack' })
    expect(way(null, 'microtasks')).toEqual({ wires: ['add microtask'], from: 'stack' })
    // A click comes from outside.
    expect(way(null, 'tasks')).toEqual({ wires: ['add task'], from: 'waiting' })
    expect(way(null, 'stack')).toBeUndefined()
  })

  it('goes back along the same wire, and never along one that does not exist', () => {
    expect(way('tasks', 'waiting')).toEqual({ wires: ['add task'], reversed: true })
    expect(way('stack', 'tasks')).toEqual({ wires: ['run task'], reversed: true })
    expect(way('stack', 'stack')).toBeUndefined()
    expect(way('microtasks', 'tasks')).toBeUndefined()
    // An async function leaves the stack at `await`, and goes on later as a microtask.
    expect(way('stack', 'microtasks')?.wires).toEqual(['add microtask'])
  })
})

describe('arrangeLoop', () => {
  const sizes: Sizes = {
    label: () => ({ width: 0, height: 0 }),
    node: (id) => {
      if (id === 'stack') return { width: 84, height: 88 }
      if (id.startsWith('head')) return { width: 120, height: 22 }
      return { width: 160, height: 48 }
    },
  }
  const shape: LoopShape = {
    stack: ['main', 'log'],
    microtasks: ['a', 'b'],
    tasks: ['c'],
    waiting: [],
    hasOutput: true,
  }
  const { nodes, paths, width, height } = arrangeLoop(shape, sizes, { width: 70, height: 34 })
  const at = (id: string) => nodes.get(id) ?? [Number.NaN, Number.NaN]

  it('piles the stack up, and has the next callback on the side where it leaves', () => {
    expect(at(itemKey('log'))[1]).toBe(at(itemKey('main'))[1] - 40)
    expect(at(itemKey('b'))[0]).toBe(at(itemKey('a'))[0] + 76)
    const leaves = paths.get('run microtask')?.[0]?.[0] ?? Number.NaN
    expect(leaves).toBeLessThan(at(itemKey('a'))[0])
    const comes = paths.get('add microtask')?.at(-1)?.[0] ?? Number.NaN
    expect(comes).toBeGreaterThan(at(itemKey('b'))[0])
  })

  it('has the areas below each other, and fits on a phone with room for what passes', () => {
    const heads = (['stack', 'microtasks', 'tasks', 'waiting', 'output'] as const).map(
      (area) => at(headKey(area))[1],
    )
    expect(heads).toEqual(heads.toSorted((a, b) => a - b))
    expect(width).toBeLessThanOrEqual(336)
    for (const path of paths.values())
      for (const [x, y] of path) {
        expect(x).toBeGreaterThanOrEqual(35)
        expect(x).toBeLessThanOrEqual(width - 35)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(height)
      }
  })
})

describe('the story of the demo', () => {
  it('prints what the program really prints, in the same order', async () => {
    const printed: string[] = []
    const console = { log: (text: string) => printed.push(text) }
    runInNewContext(code, { console, setTimeout })
    await new Promise((done) => setTimeout(done, 20))
    expect(story.at(-1)?.output).toEqual(printed)
  })

  it('prints only at a line that prints, and what is on the stack', () => {
    const lines = code.split('\n')
    story.forEach(({ output = [], line, stack }, i) => {
      const fresh = output.slice(story[i - 1]?.output?.length ?? 0)
      for (const text of fresh) {
        expect(lines[(line ?? 0) - 1]).toContain(`'${text}'`)
        expect(['script', text]).toContain(stack.at(-1))
      }
    })
  })

  it('never runs a task while a microtask waits', () => {
    story.forEach((one, i) => {
      if (one.stack.includes('timer')) expect(story[i - 1]?.microtasks ?? []).toEqual([])
    })
  })
})
