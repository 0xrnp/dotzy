import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { PlanList, type PlanStep } from '.'

const plan: PlanStep[] = [
  { id: 'a', title: 'Read', state: 'done' },
  { id: 'b', title: 'Write', state: 'running' },
  { id: 'c', title: 'Test', state: 'waiting' },
  { id: 'd', title: 'Ship', state: 'waiting' },
]
let update = (_: PlanStep[]) => {}
const changed = vi.fn()
function Page({ start = plan }: { start?: PlanStep[] }) {
  const [steps, setSteps] = useState(start)
  update = setSteps
  return (
    <PlanList
      label="Plan"
      steps={steps}
      onChange={(next) => {
        changed(next)
        setSteps(next)
      }}
    />
  )
}
const titles = () => changed.mock.lastCall?.[0].map((step: PlanStep) => step.title)
const choose = async (title: string, action: string) => {
  await userEvent.click(screen.getByRole('button', { name: `Change: ${title}` }))
  await userEvent.click(await screen.findByRole('menuitem', { name: action }))
}

describe('PlanList', () => {
  it('says how far it is, and what each step does', () => {
    render(<PlanList label="Plan" steps={plan} />)
    expect(screen.getByText('1 of 4 done')).toBeTruthy()
    const items = screen.getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      'Read: done',
      'Write: running',
      'Test: waiting',
      'Ship: waiting',
    ])
    expect(items[1]?.getAttribute('aria-current')).toBe('step')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('shows what was changed and dropped, and leaves dropped steps out of the count', () => {
    const steps: PlanStep[] = [
      { id: 'a', title: 'New', was: 'Old', change: 'changed', state: 'done' },
      { id: 'b', title: 'Gone', state: 'dropped', note: 'No need' },
    ]
    render(<PlanList label="Plan" steps={steps} />)
    expect(screen.getByRole('deletion').textContent).toBe('Old')
    expect(screen.getByText('changed')).toBeTruthy()
    expect(screen.getByText('No need')).toBeTruthy()
    expect(screen.getByText('1 of 1 done')).toBeTruthy()
  })

  it('tells what changed, one time for each', () => {
    render(<Page />)
    const [status] = screen.getAllByRole('status')
    expect(status?.textContent).toBe('')
    act(() =>
      update(
        plan.map((step) =>
          step.id === 'b'
            ? { ...step, state: 'done' }
            : step.id === 'c'
              ? { ...step, state: 'running' }
              : step,
        ),
      ),
    )
    expect(status?.textContent).toBe('Write, done. Test, running. 2 of 4 done')
  })

  it('renames a step with the keyboard, and gives the focus back', async () => {
    changed.mockClear()
    render(<Page />)
    await choose('Test', 'Rename')
    const field = await screen.findByRole('textbox', { name: 'New words for: Test' })
    await waitFor(() => expect(document.activeElement).toBe(field))
    await userEvent.clear(field)
    await userEvent.type(field, 'Test twice{Enter}')
    expect(changed).toHaveBeenCalledTimes(1)
    expect(changed.mock.lastCall?.[0][2]).toEqual({
      ...plan[2],
      title: 'Test twice',
      change: 'changed',
      was: 'Test',
    })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Change: Test twice' }))
  })

  it('forgets new words on Escape', async () => {
    changed.mockClear()
    render(<Page />)
    await choose('Test', 'Rename')
    await userEvent.type(await screen.findByRole('textbox', { name: /New words/ }), 'x{Escape}')
    expect(changed).not.toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Change: Test' })).toBeTruthy()
  })

  it('moves and drops only what has not begun', async () => {
    changed.mockClear()
    render(<Page />)
    expect(screen.queryByRole('button', { name: 'Change: Write' })).toBeNull()
    await choose('Ship', 'Move up')
    expect(titles()).toEqual(['Read', 'Write', 'Ship', 'Test'])
    await userEvent.click(screen.getByRole('button', { name: 'Change: Ship' }))
    const up = await screen.findByRole('menuitem', { name: 'Move up' })
    expect(up.getAttribute('aria-disabled')).toBe('true')
    await userEvent.keyboard('{Escape}')
    await choose('Ship', 'Drop')
    expect(changed.mock.lastCall?.[0][2].state).toBe('dropped')
    await choose('Ship', 'Put back')
    expect(changed.mock.lastCall?.[0][2].state).toBe('waiting')
  })

  it('adds steps, each with an id of its own', async () => {
    changed.mockClear()
    render(<Page start={[]} />)
    expect(screen.getByText('No plan yet')).toBeTruthy()
    const field = screen.getByRole('textbox', { name: 'Add a step' })
    await userEvent.type(field, '  {Enter}One{Enter}Two{Enter}')
    expect(titles()).toEqual(['One', 'Two'])
    const ids = changed.mock.lastCall?.[0].map((step: PlanStep) => step.id)
    expect(new Set(ids).size).toBe(2)
    expect(document.activeElement).toBe(field)
  })

  it('keeps what someone writes when the agent takes the step away', async () => {
    render(<Page />)
    await choose('Test', 'Rename')
    const field = await screen.findByRole('textbox', { name: /New words/ })
    await userEvent.clear(field)
    await userEvent.type(field, 'Half a thou')
    act(() => update(plan.slice(0, 2)))
    const add = screen.getByRole('textbox', { name: 'Add a step' })
    expect(add).toHaveProperty('value', 'Half a thou')
    expect(document.activeElement).toBe(add)
  })

  it('keeps the focus when the step that has it begins', () => {
    render(<Page />)
    screen.getByRole('button', { name: 'Change: Test' }).focus()
    act(() => update(plan.map((step) => (step.id === 'c' ? { ...step, state: 'running' } : step))))
    expect(document.activeElement?.className).toBe('dz-planlist')
  })

  it('counts the same id once', () => {
    render(<PlanList label="Plan" steps={[...plan, { id: 'a', title: 'Again', state: 'done' }]} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
  })

  it('shows characters that hide or turn the words of a step around', () => {
    const step: PlanStep = {
      id: 'a',
      title: 'Read\u202Eit',
      was: 'Re\u200Bad',
      note: 'no\u2066te',
      state: 'waiting',
    }
    render(<PlanList label="Plan" steps={[step]} />)
    expect(screen.getByRole('listitem').textContent).toBe(
      'Read\\u202EitRe\\u200Bad: waitingno\\u2066te',
    )
  })

  it('keeps the words of a lost step beside those that wait to be added', async () => {
    render(<Page />)
    await userEvent.type(screen.getByRole('textbox', { name: 'Add a step' }), 'my draft')
    await choose('Test', 'Rename')
    const field = await screen.findByRole('textbox', { name: /New words/ })
    await userEvent.clear(field)
    await userEvent.type(field, 'long words')
    act(() => update(plan.slice(0, 2)))
    const add = screen.getByRole('textbox', { name: 'Add a step' })
    expect(add).toHaveProperty('value', 'my draft; long words')
  })

  it('does not take the old words of a lost step for new ones', async () => {
    render(<Page />)
    await choose('Test', 'Rename')
    await screen.findByRole('textbox', { name: /New words/ })
    act(() => update(plan.slice(0, 2)))
    expect(screen.getByRole('textbox', { name: 'Add a step' })).toHaveProperty('value', '')
  })

  it.each([{ isComposing: true }, { keyCode: 229 }])(
    'leaves Escape and Enter to someone who composes a word: %o',
    async (composing) => {
      changed.mockClear()
      render(<Page />)
      await choose('Test', 'Rename')
      const field = await screen.findByRole('textbox', { name: /New words/ })
      await userEvent.type(field, 'x')
      fireEvent.keyDown(field, { key: 'Enter', ...composing })
      expect(changed).not.toHaveBeenCalled()
      fireEvent.keyDown(field, { key: 'Escape', ...composing })
      expect(field.isConnected).toBe(true)
    },
  )

  it('adds the new words of a step that has begun in the meantime as another step', async () => {
    changed.mockClear()
    render(<Page />)
    await choose('Test', 'Rename')
    const field = await screen.findByRole('textbox', { name: /New words/ })
    await userEvent.clear(field)
    await userEvent.type(field, 'Test twice')
    act(() => update(plan.map((step) => (step.id === 'c' ? { ...step, state: 'running' } : step))))
    await userEvent.type(field, '{Enter}')
    expect(titles()).toEqual(['Read', 'Write', 'Test', 'Ship', 'Test twice'])
  })

  it('is not busy around the words that say what changed', () => {
    render(<PlanList label="Plan" steps={plan} />)
    expect(document.querySelector('[aria-busy]')?.textContent).toContain('Write')
    for (const status of screen.getAllByRole('status')) {
      expect(status.closest('[aria-busy]')).toBeNull()
    }
  })
})
