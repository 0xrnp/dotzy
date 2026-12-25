import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { AgentRun, type AgentStep } from '.'
import { arrange, type RunRow } from './rows'
import { tidy } from './steps'
import { formatDuration } from './time'

const step = (id: string, rest: Partial<AgentStep> = {}): AgentStep => ({
  id,
  kind: 'tool',
  title: `step ${id}`,
  state: 'done',
  ...rest,
})
const many = (count: number, rest: Partial<AgentStep> = {}) =>
  Array.from({ length: count }, (_, i) =>
    step(`${i}`, { startedAt: i * 10_000, endedAt: (i + 1) * 10_000, ...rest }),
  )

const lines = () =>
  [...document.querySelectorAll('.dz-run-row')].map((row) => row.textContent?.replace(/\s+/g, ' '))

describe('AgentRun', () => {
  it('is a tree of named lists that says the kind and state of every step', () => {
    render(
      <AgentRun
        label="Fix it"
        steps={[
          step('a', { kind: 'think' }),
          step('b', {
            kind: 'agent',
            state: 'running',
            children: [step('c', { state: 'failed' }), step('d', { state: 'waiting' })],
          }),
        ]}
      />,
    )
    const region = screen.getByRole('region', { name: 'Fix it' })
    const [top] = within(region).getAllByRole('list')
    expect(top?.children).toHaveLength(2)
    const agent = top?.children[1]
    expect(agent?.querySelector('ol')?.children).toHaveLength(2)
    expect(lines()).toEqual([
      'Thought: step a, done',
      'Agent: step b, running',
      'Tool: step c, failed',
      'Tool: step d, waiting',
    ])
  })

  it('opens a step to its detail, as text', async () => {
    render(<AgentRun label="Fix it" steps={[step('a', { detail: '<b>42</b> matches' })]} />)
    const toggle = screen.getByRole('button', { name: /step a/ })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const detail = document.getElementById(toggle.getAttribute('aria-controls') ?? '')
    expect(detail?.textContent).toBe('<b>42</b> matches')
  })

  it('shows why a step failed without being asked', () => {
    render(
      <AgentRun label="Fix it" steps={[step('a', { state: 'failed', detail: 'no such file' })]} />,
    )
    expect(screen.getByText('no such file')).toBeTruthy()
  })

  it('moves between steps with the arrow keys, and in and out of an agent', async () => {
    render(
      <AgentRun
        label="Fix it"
        steps={[
          step('a', { detail: 'x' }),
          step('b', { kind: 'agent', state: 'running', children: [step('c', { detail: 'x' })] }),
        ]}
      />,
    )
    const focused = () => document.activeElement?.textContent
    screen.getByRole('button', { name: /step a/ }).focus()
    await userEvent.keyboard('{ArrowDown}')
    expect(focused()).toContain('step b')
    await userEvent.keyboard('{ArrowRight}')
    expect(focused()).toContain('step c')
    await userEvent.keyboard('{ArrowLeft}')
    expect(focused()).toContain('step b')
    await userEvent.keyboard('{ArrowLeft}')
    expect(screen.queryByRole('button', { name: /step c/ })).toBeNull()
    await userEvent.keyboard('{Home}')
    expect(focused()).toContain('step a')
  })

  describe('approval', () => {
    const ask = step('push', { kind: 'approval', state: 'running', detail: 'git push' })

    it('says what is asked, at once and in full, and passes on the answer once', async () => {
      const onDecision = vi.fn(() => new Promise(() => {}))
      render(<AgentRun label="Fix it" steps={[ask]} onDecision={onDecision} />)
      expect(screen.getByRole('alert').textContent).toBe('Needs your approval: step push')
      expect(screen.getByText('git push')).toBeTruthy()
      const approve = screen.getByRole('button', { name: 'Approve' })
      await userEvent.dblClick(approve)
      expect(onDecision).toHaveBeenCalledExactlyOnceWith(ask, 'approve')
      expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Deny' }).disabled).toBe(true)
    })

    it('can be answered again when the answer did not arrive', async () => {
      vi.stubGlobal('reportError', vi.fn())
      const onDecision = vi.fn().mockRejectedValueOnce(new Error('offline'))
      render(<AgentRun label="Fix it" steps={[ask]} onDecision={onDecision} />)
      await userEvent.click(screen.getByRole('button', { name: 'Deny' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Try again' }))
      expect(onDecision.mock.calls.map(([, decision]) => decision)).toEqual(['deny', 'deny'])
      vi.unstubAllGlobals()
    })

    it('keeps the focus in the run once it is answered, and says how', async () => {
      const view = (state: AgentStep['state']) => (
        <AgentRun label="Fix it" steps={[{ ...ask, state }]} onDecision={() => {}} />
      )
      const { rerender } = render(view('running'))
      await userEvent.click(screen.getByRole('button', { name: 'Deny' }))
      rerender(view('stopped'))
      expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Fix it' }))
      expect(lines()).toEqual(['Approval: step push, denied'])
      expect(screen.getByRole('alert').textContent).toBe('')
    })
  })

  describe('folding', () => {
    const running = step('now', { state: 'running', startedAt: Date.now() })
    const opened = () => screen.getByRole('button', { expanded: true })

    it('puts finished steps into one line that counts what failed, and opens again', async () => {
      const steps = many(20).map((s, i) => (i === 7 ? { ...s, state: 'failed' as const } : s))
      render(<AgentRun label="Fix it" steps={[...steps, running]} />)
      const fold = screen.getByRole('button', { name: /^17 steps, 1 failed ?, 2 min 50 s$/ })
      expect(lines()).toHaveLength(5)
      await userEvent.click(fold)
      expect(lines()).toHaveLength(22)
      expect(fold.closest('li')?.querySelectorAll('li')).toHaveLength(17)
      await userEvent.click(fold)
      expect(lines()).toHaveLength(5)
    })

    it('folds nothing when told to keep everything', () => {
      render(<AgentRun label="Fix it" steps={[...many(20), running]} keep={Infinity} />)
      expect(lines()).toHaveLength(21)
    })

    it('leaves what the reader opened where it is while the run goes on', async () => {
      const early = many(3, { detail: 'found it' })
      const { rerender } = render(<AgentRun label="Fix it" steps={early} />)
      await userEvent.click(screen.getByRole('button', { name: /step 0/ }))
      rerender(<AgentRun label="Fix it" steps={[...early, ...many(12).slice(3), running]} />)
      expect(opened().textContent).toContain('step 0')
      expect(screen.getByText('found it')).toBeTruthy()
      expect(lines()).toHaveLength(13)
    })

    it('closes an agent once the run has moved on from it', () => {
      const agent = step('a', { kind: 'agent', children: many(2) })
      const { rerender } = render(<AgentRun label="Fix it" steps={[agent]} />)
      expect(lines()).toHaveLength(3)
      rerender(<AgentRun label="Fix it" steps={[agent, running]} />)
      expect(lines()).toEqual(['Agent: step a, done', 'Tool: step now, running, 0 s'])
    })
  })

  describe('time', () => {
    afterEach(() => {
      vi.useRealTimers()
    })

    it('counts whole seconds while a step runs', () => {
      vi.useFakeTimers({ now: 1_000_000 })
      render(
        <AgentRun
          label="Fix it"
          steps={[step('a', { state: 'running', startedAt: 1_000_000 - 2_400 })]}
        />,
      )
      const time = () => document.querySelector('.dz-run-time')?.textContent
      expect(time()).toBe(', 2 s')
      act(() => vi.advanceTimersByTime(599))
      expect(time()).toBe(', 2 s')
      act(() => vi.advanceTimersByTime(1))
      expect(time()).toBe(', 3 s')
      act(() => vi.advanceTimersByTime(60_000))
      expect(time()).toBe(', 1 min 3 s')
    })

    it('starts in the browser from what the server wrote, however long that took', () => {
      vi.useFakeTimers({ now: 1_000_000 })
      const page = (
        <AgentRun
          label="Fix it"
          steps={[step('a', { state: 'running', startedAt: 1_000_000 - 2_400 })]}
        />
      )
      const box = document.body.appendChild(document.createElement('div'))
      box.innerHTML = renderToString(page)
      vi.setSystemTime(1_005_000)
      const problems: unknown[] = []
      let leave = () => {}
      act(() => {
        const root = hydrateRoot(box, page, { onRecoverableError: (error) => problems.push(error) })
        leave = () => root.unmount()
      })
      expect(problems).toEqual([])
      expect(box.querySelector('.dz-run-time')?.textContent).toBe(', 7 s')
      act(leave)
      box.remove()
    })

    it('reads well at every length', () => {
      expect([40, 9_940, 9_960, 59_700, 130_000, 3_900_000].map(formatDuration)).toEqual([
        '0.1 s',
        '9.9 s',
        '10 s',
        '1 min 0 s',
        '2 min 10 s',
        '1 h 5 min',
      ])
    })
  })

  it('tells of failures and of the end, and of nothing else', () => {
    const news = () => document.querySelector('.dz-run > [role="status"]')?.textContent
    const view = (steps: AgentStep[]) => <AgentRun label="Fix it" steps={steps} />
    const { rerender } = render(view([step('a', { state: 'running' })]))
    rerender(view([step('a'), step('b', { state: 'running' })]))
    expect(news()).toBe('')
    rerender(view([step('a'), step('b', { state: 'failed' }), step('c', { state: 'running' })]))
    expect(news()).toBe('step b, failed.')
    rerender(view([step('a'), step('b', { state: 'failed' }), step('c')]))
    expect(news()).toBe('Fix it: done, 3 steps.')
  })

  it('keeps following when it is off, and has no button for it', async () => {
    render(<AgentRun label="Fix it" steps={[step('a', { detail: 'x' })]} follow={false} />)
    fireEvent.click(screen.getByRole('button', { name: /step a/ }))
    await waitFor(() => expect(screen.getAllByRole('button')).toHaveLength(1))
  })
})

describe('arrange', () => {
  const flat = (rows: RunRow[]): RunRow[] => rows.flatMap((row) => [row, ...flat(row.children)])
  const none = new Map<string, boolean>()
  const drawn = (steps: AgentStep[], keep = Number.POSITIVE_INFINITY) => {
    const { rows } = arrange(steps, tidy(steps, keep, none), none)
    return flat(rows).map((row) => ({
      key: row.key,
      lane: row.lane,
      wires: row.links.map(({ from, to, signal }) => `${from}>${to} ${signal}`),
    }))
  }

  it('lights the wire where the run has been, runs it where it is and breaks it on failure', () => {
    expect(
      drawn([step('a'), step('b', { state: 'failed' }), step('c', { state: 'running' })]),
    ).toEqual([
      { key: 'a', lane: 0, wires: ['0>0 done'] },
      { key: 'b', lane: 0, wires: ['0>0 failed'] },
      { key: 'c', lane: 0, wires: ['0>0 busy'] },
    ])
    expect(drawn([step('a')])[0]?.wires).toEqual([])
    expect(drawn([step('a', { kind: 'approval', state: 'running' })])[0]?.wires).toEqual([
      '0>0 open',
    ])
  })

  it('gives agents that overlap wires of their own, which join when each has finished', () => {
    const child = (id: string, state: AgentStep['state']) => step(id, { state })
    const run = (first: Partial<AgentStep>, after: AgentStep[] = []) =>
      drawn([
        step('plan'),
        step('A', { kind: 'agent', startedAt: 10, children: [child('a1', 'done')], ...first }),
        step('B', {
          kind: 'agent',
          startedAt: 20,
          state: 'running',
          children: [child('b1', 'running')],
        }),
        ...after,
      ])
    expect(run({ state: 'running' })).toEqual([
      { key: 'plan', lane: 0, wires: ['0>0 done', '0>1 done', '0>2 done'] },
      { key: 'A', lane: 1, wires: ['0>0 idle', '1>1 done', '2>2 done'] },
      { key: 'a1', lane: 1, wires: ['0>0 idle', '1>1 busy', '2>2 done'] },
      { key: 'B', lane: 2, wires: ['0>0 idle', '2>2 done'] },
      { key: 'b1', lane: 2, wires: ['2>2 busy'] },
    ])
    expect(run({ endedAt: 30 })[2]?.wires).toEqual(['0>0 idle', '1>0 done', '2>2 done'])
    // The first had ended before the second began, so it is closed and they share a lane.
    expect(run({ endedAt: 15 }).map((row) => [row.key, row.lane])).toEqual([
      ['plan', 0],
      ['A', 1],
      ['B', 1],
      ['b1', 1],
    ])
  })

  it('does not fold a step that the reader has open', () => {
    const steps = Array.from({ length: 9 }, (_, i) => step(`${i}`))
    const folds = (open: string) => [...tidy(steps, 2, new Map([[open, true]])).folds.keys()]
    expect(folds('none')).toHaveLength(7)
    expect(folds('3')).toEqual(['0', '1', '2', '4', '5', '6'])
  })

  it('folds agents that ran together as one', () => {
    const agent = (id: string, startedAt: number) =>
      step(id, { kind: 'agent', startedAt, endedAt: startedAt + 100 })
    const steps = [step('a'), step('b'), agent('A', 0), agent('B', 50), step('c'), step('d')]
    // Three to keep would cut between the two agents.
    expect(drawn(steps, 3).map((row) => row.key)).toEqual(['a', 'b', 'A', 'B', 'c', 'd'])
    expect(drawn(steps, 2).map((row) => row.key)).toEqual(['fold a', 'c', 'd'])
  })
})
