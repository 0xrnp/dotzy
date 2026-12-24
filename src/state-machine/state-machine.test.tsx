import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { StateMachine } from '.'
import { arrangeMachine } from './layout'
import { breaker, breakerFrames } from './state-machine.demo'

const states = [{ id: 'idle' }, { id: 'busy', label: 'loading' }, { id: 'done' }]
const transitions = [
  { from: 'idle', to: 'busy', event: 'press' },
  { from: 'busy', to: 'done', event: 'answer', label: 'answer in time' },
  { from: 'busy', to: 'idle', event: 'stop' },
  { from: 'busy', to: 'busy', event: 'press' },
]
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }))
const said = () => screen.getByRole('status').textContent
const lit = () => document.querySelector('[data-taken]')?.textContent

describe('StateMachine', () => {
  it('lets the reader fire events, and only the ones that lead somewhere', async () => {
    const onEvent = vi.fn()
    render(
      <StateMachine label="Button" states={states} transitions={transitions} onEvent={onEvent} />,
    )
    expect(said()).toBe('Current state: idle')
    expect(screen.getByRole('button', { name: 'answer' }).getAttribute('aria-disabled')).toBe(
      'true',
    )
    await press('answer')
    expect(onEvent).not.toHaveBeenCalled()

    await press('press')
    expect(said()).toBe('Current state: loading')
    expect(lit()).toBe('press')
    // The button is off now for the state it led to, but it keeps the focus.
    await press('answer')
    expect(said()).toBe('Current state: done')
    expect(lit()).toBe('answer in time')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'answer' }))
    expect(onEvent.mock.calls).toEqual([['press'], ['answer']])
  })

  it('leaves the state to the app when it is given', async () => {
    const machine = (state: string) => (
      <StateMachine label="Button" states={states} transitions={transitions} state={state} />
    )
    const { rerender } = render(machine('idle'))
    await press('press')
    expect(said()).toBe('Current state: idle')
    // The app moves on by itself, for example because a timer ended.
    act(() => rerender(machine('busy')))
    expect(said()).toBe('Current state: loading')
    act(() => rerender(machine('done')))
    expect(lit()).toBe('answer in time')
  })

  it('plays frames, without buttons', () => {
    const frames = [
      { caption: 'Nothing yet.', state: 'idle' },
      { caption: 'Pressed.', state: 'busy', event: 'press', notes: { busy: '40 %' } },
    ]
    render(
      <StateMachine
        label="Button"
        states={states}
        transitions={transitions}
        frames={frames}
        step={1}
      />,
    )
    expect(screen.queryByRole('button')).toBeNull()
    expect(lit()).toBe('press')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Current state: loading',
      'idle; press → loading',
      'loading, 40 %; answer in time → done; stop → idle; press → loading',
      'done',
    ])
  })
})

describe('arrangeMachine', () => {
  const sizes = {
    node: (id: string) => ({ width: 70 + id.length * 6, height: 44 }),
    label: (key: string) => ({ width: 40 + (key.length % 5) * 14, height: 18 }),
  }
  const names = ['a', 'bb', 'ccc', 'dddd', 'eeeee']
  const move = (from: string, to: string) => ({ key: `${from} to ${to}`, from, to })

  it('keeps labels off each other and off the states', () => {
    for (let count = 1; count <= 5; count++) {
      const some = names.slice(0, count)
      const moves = some.flatMap((from, i) => {
        const next = some[(i + 1) % count] ?? from
        return [move(from, next), ...(i % 2 === 0 && count > 2 ? [move(next, from)] : [])]
      })
      for (const room of [328, 900]) {
        const { nodes, labels, width, height } = arrangeMachine(some, moves, sizes, room)
        const boxes = [
          ...some.map((id) => ({ at: nodes.get(id), ...sizes.node(id) })),
          ...moves.map(({ key }) => ({ at: labels?.get(key), ...sizes.label(key) })),
        ]
        boxes.forEach(({ at: [x, y] = [0, 0], ...one }, i) => {
          expect(x - one.width / 2).toBeGreaterThanOrEqual(0)
          expect(x + one.width / 2).toBeLessThanOrEqual(width)
          expect(y + one.height / 2).toBeLessThanOrEqual(height)
          for (const { at: [ox, oy] = [0, 0], ...two } of boxes.slice(i + 1)) {
            const clear =
              Math.abs(ox - x) >= (one.width + two.width) / 2 ||
              Math.abs(oy - y) >= (one.height + two.height) / 2
            expect(clear).toBe(true)
          }
        })
      }
    }
  })

  it('stands up in a narrow box instead of getting too wide', () => {
    // The circuit breaker of the demo, on a phone.
    const wide: Record<string, number> = { closed: 150, open: 165, half: 135 }
    const labels: Record<string, number> = {
      'closed to open': 76,
      'open to half': 101,
      'half to open': 58,
      'half to closed': 58,
    }
    const phone = {
      node: (id: string) => ({ width: wide[id] ?? 0, height: 46 }),
      label: (key: string) => ({ width: labels[key] ?? 0, height: 19 }),
    }
    const moves = [
      move('closed', 'open'),
      move('open', 'half'),
      move('half', 'open'),
      move('half', 'closed'),
    ]
    const arrange = (room: number) => arrangeMachine(Object.keys(wide), moves, phone, room)
    const heights = (room: number) =>
      [...arrange(room).nodes.values()].map(([, y]) => Math.round(y))
    expect(arrange(328).width).toBe(328)
    expect(new Set(heights(328)).size).toBe(3)
    expect(new Set(heights(900)).size).toBe(2)
  })
})

describe('breaker', () => {
  const run = (events: Parameters<typeof breaker>[1][]) =>
    events.reduce(breaker, { state: 'closed', failures: 0 })

  it('opens only after three failures in a row', () => {
    expect(run(['failure', 'failure'])).toEqual({ state: 'closed', failures: 2 })
    expect(run(['failure', 'failure', 'success', 'failure', 'failure']).state).toBe('closed')
    expect(run(['failure', 'failure', 'failure']).state).toBe('open')
  })

  it('tries one call after the wait, and believes it', () => {
    const open: Parameters<typeof breaker>[1][] = ['failure', 'failure', 'failure']
    expect(run([...open, 'success']).state).toBe('open')
    expect(run([...open, 'wait is over']).state).toBe('half open')
    expect(run([...open, 'wait is over', 'failure']).state).toBe('open')
    expect(run([...open, 'wait is over', 'success'])).toEqual({ state: 'closed', failures: 0 })
  })

  it('has a caption for every step of the story', () => {
    const frames = breakerFrames(['failure', 'failure', 'failure', 'success', 'wait is over'])
    expect(frames.map(({ state }) => state)).toEqual([
      'closed',
      'closed',
      'closed',
      'open',
      'open',
      'half open',
    ])
    expect(frames[2]?.caption).toContain('2 in a row')
    expect(frames[4]?.caption).toContain('changes nothing')
  })
})
