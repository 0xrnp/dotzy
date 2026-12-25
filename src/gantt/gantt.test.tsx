import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Gantt, type GanttProps, type GanttTask } from '.'

const tasks: GanttTask[] = [
  { id: 'dig', label: 'Dig', group: 'Garden', start: '2026-10-05', end: '2026-10-07', progress: 1 },
  {
    id: 'plant',
    label: 'Plant',
    group: 'Garden',
    start: '2026-10-08',
    end: '2026-10-09',
    needs: ['dig'],
  },
  { id: 'party', label: 'Party', start: '2026-10-10', needs: ['plant'] },
]
const show = (props: Partial<GanttProps> = {}) =>
  render(<Gantt label="garden" tasks={tasks} today="2026-10-08" locale="en-GB" {...props} />)
const grid = () => screen.getByRole('treegrid', { name: 'garden' })
const row = (name: string) => screen.getByRole('row', { name: new RegExp(`^${name}`) })
/** Start and end of a task, as they are read out. */
const datesOf = (name: string) =>
  within(row(name))
    .getAllByRole('cell')
    .slice(0, 2)
    .map((cell) => cell.textContent)

/** A page that takes the new dates at once, and does not take them back. */
function Eager({ save, ...rest }: { save: () => Promise<unknown> } & Partial<GanttProps>) {
  const [kept, setKept] = useState(tasks)
  return (
    <Gantt
      {...rest}
      label="garden"
      tasks={kept}
      today={null}
      locale="en-GB"
      editable
      onTasksChange={(next) => {
        setKept(next)
        return save()
      }}
    />
  )
}

describe('Gantt', () => {
  it('is a tree grid with everything in words', () => {
    show({ critical: true })
    expect(screen.getAllByRole('columnheader').map((one) => one.textContent)).toEqual([
      'Task',
      'Start',
      'End',
      'State',
    ])
    expect(row('Garden').getAttribute('aria-expanded')).toBe('true')
    expect(row('Dig').textContent).toContain('100% finished')
    expect(row('Party').textContent).toContain('milestone, decides the end, needs Plant')
    expect(datesOf('Plant')).toEqual(['8 Oct 2026', '9 Oct 2026'])
  })

  it('cannot be changed unless the page says so', async () => {
    const onTasksChange = vi.fn()
    show({ onTasksChange })
    grid().focus()
    await userEvent.keyboard('{ArrowDown} {ArrowRight}{Enter}')
    expect(onTasksChange).not.toHaveBeenCalled()
    expect(grid().getAttribute('aria-readonly')).toBe('true')
  })

  it('moves and stretches a task with keys, and marks what needs it', async () => {
    const onTasksChange = vi.fn()
    show({ tasks: undefined, defaultTasks: tasks, editable: true, onTasksChange })
    grid().focus()
    await userEvent.keyboard('{ArrowDown} {ArrowRight}{Shift>}{ArrowRight}{/Shift}')
    expect(row('Plant').textContent).toContain('too early, Dig ends first, so not before 10 Oct')
    expect(onTasksChange).not.toHaveBeenCalled()
    await userEvent.keyboard(' ')
    expect(datesOf('Dig')).toEqual(['6 Oct 2026', '9 Oct 2026'])
    expect(datesOf('Plant')).toEqual(['8 Oct 2026', '9 Oct 2026'])
    const [next, change] = onTasksChange.mock.calls[0] ?? []
    expect(next[0]).toMatchObject({ start: '2026-10-06', end: '2026-10-09', progress: 1 })
    expect(next.slice(1)).toEqual(tasks.slice(1))
    expect(change.before).toBe(tasks[0])
  })

  it('keeps one day of a task, and puts it back on Escape', async () => {
    const onTasksChange = vi.fn()
    show({ editable: true, onTasksChange })
    grid().focus()
    await userEvent.keyboard(
      '{ArrowDown}{ArrowDown} {Shift>}{ArrowLeft}{ArrowLeft}{ArrowLeft}{/Shift}',
    )
    expect(datesOf('Plant')).toEqual(['8 Oct 2026', '8 Oct 2026'])
    await userEvent.keyboard('{Escape}')
    expect(datesOf('Plant')).toEqual(['8 Oct 2026', '9 Oct 2026'])
    expect(onTasksChange).not.toHaveBeenCalled()
  })

  it('has buttons for someone who can press, but not drag', async () => {
    show({ tasks: undefined, defaultTasks: tasks, editable: true })
    grid().focus()
    await userEvent.keyboard('{ArrowDown} ')
    await userEvent.click(screen.getByRole('button', { name: 'Later' }))
    await userEvent.click(screen.getByRole('button', { name: 'Longer' }))
    await userEvent.click(screen.getByRole('button', { name: 'Put down' }))
    expect(datesOf('Dig')).toEqual(['6 Oct 2026', '9 Oct 2026'])
    expect(screen.queryByRole('button', { name: 'Later' })).toBeNull()
  })

  it('shows a new date while it is saved, and goes back when the page refuses it', async () => {
    let refuse = (_: Error) => {}
    const onTasksChangeError = vi.fn()
    const save = () =>
      new Promise((_, no) => {
        refuse = no
      })
    render(<Eager save={save} onTasksChangeError={onTasksChangeError} />)
    grid().focus()
    await userEvent.keyboard('{ArrowDown} {ArrowRight} ')
    expect(datesOf('Dig')).toEqual(['6 Oct 2026', '8 Oct 2026'])
    expect(row('Dig').getAttribute('aria-busy')).toBe('true')
    // It cannot be picked up again while that is not decided.
    await userEvent.keyboard(' {ArrowRight} ')
    expect(datesOf('Dig')).toEqual(['6 Oct 2026', '8 Oct 2026'])
    const error = new Error('closed')
    await act(async () => refuse(error))
    expect(datesOf('Dig')).toEqual(['5 Oct 2026', '7 Oct 2026'])
    expect(screen.getByText('Dig could not be moved, and is back at 5 – 7 Oct 2026')).toBeTruthy()
    expect(onTasksChangeError.mock.calls[0]?.[0]).toBe(error)
  })

  it('tells of a refusal that comes after it is gone', async () => {
    const onTasksChangeError = vi.fn()
    let refuse = (_: Error) => {}
    const { unmount } = show({
      editable: true,
      onTasksChangeError,
      onTasksChange: () => ({
        // biome-ignore lint/suspicious/noThenProperty: a query has a `then` of its own
        then: (_: unknown, no: (error: Error) => void) => {
          refuse = no
        },
      }),
    })
    grid().focus()
    await userEvent.keyboard('{ArrowDown} {ArrowRight} ')
    await waitFor(() => expect(row('Dig').getAttribute('aria-busy')).toBe('true'))
    unmount()
    await act(async () => refuse(new Error('late')))
    expect(onTasksChangeError).toHaveBeenCalledOnce()
  })

  it('drops a task that the page takes away while it is held', async () => {
    const onTasksChange = vi.fn()
    const props = { label: 'garden', today: null, editable: true, onTasksChange }
    const { rerender } = render(<Gantt {...props} tasks={tasks} />)
    grid().focus()
    await userEvent.keyboard('{ArrowDown} {ArrowRight}')
    rerender(<Gantt {...props} tasks={tasks.slice(1)} />)
    await userEvent.keyboard(' ')
    expect(onTasksChange).not.toHaveBeenCalled()
  })

  it('folds a group, and keeps the keyboard in it', async () => {
    const onFoldedChange = vi.fn()
    show({ onFoldedChange })
    grid().focus()
    await userEvent.keyboard('{ArrowDown}{ArrowLeft}{ArrowLeft}')
    expect(onFoldedChange).toHaveBeenCalledWith(['Garden'])
    expect(screen.queryByRole('row', { name: /^Dig/ })).toBeNull()
    expect(grid().getAttribute('aria-activedescendant')).toBe(row('Garden').id)
    expect(row('Garden').textContent).toContain('2 inside')
  })

  it('leaves keys with Ctrl, Alt or Cmd to the browser, and a press to the page', async () => {
    const onTaskPress = vi.fn()
    show({ onTaskPress })
    grid().focus()
    for (const key of ['altKey', 'ctrlKey', 'metaKey'])
      expect(fireEvent.keyDown(grid(), { key: 'ArrowDown', [key]: true })).toBe(true)
    expect(fireEvent.keyDown(grid(), { key: 'ArrowDown' })).toBe(false)
    await userEvent.keyboard('{Enter}')
    await userEvent.click(within(row('Party')).getByText('Party'))
    expect(onTaskPress.mock.calls.map(([one]) => one.id)).toEqual(['dig', 'party'])
  })

  it('says in words that tasks wait for each other', () => {
    show({
      tasks: [
        { id: 'a', label: 'Egg', start: '2026-10-05', end: '2026-10-06', needs: ['b'] },
        { id: 'b', label: 'Hen', start: '2026-10-07', end: '2026-10-08', needs: ['a'] },
      ],
    })
    expect(screen.getByText(/wait for each other, so none of them can begin/)).toBeTruthy()
    expect(row('Egg').textContent).toContain('waits for itself')
  })

  it('draws only the rows that can be seen, also with 5,000 tasks', () => {
    const many = Array.from({ length: 5000 }, (_, i) => ({
      id: `${i}`,
      label: `Task ${i}`,
      start: '2026-10-05',
      end: '2026-10-06',
    }))
    show({ tasks: many })
    expect(screen.getAllByRole('row').length).toBeLessThan(60)
    expect(grid().getAttribute('aria-rowcount')).toBe('5001')
  })

  it('stands empty, in strict mode, and without dates that can be read', () => {
    show({ tasks: [], empty: 'Nothing to do' })
    expect(screen.getByText('Nothing to do')).toBeTruthy()
    const quiet = vi.spyOn(console, 'warn').mockImplementation(() => {})
    render(
      <StrictMode>
        <Gantt label="odd" tasks={[{ id: 'a', label: 'When?', start: 'one day' }]} />
      </StrictMode>,
    )
    expect(screen.getByRole('row', { name: /^When\?/ }).textContent).toContain('no dates')
    expect(quiet).toHaveBeenCalled()
    quiet.mockRestore()
  })

  it('keeps the first task under the pointer while it is dragged later', () => {
    const save = vi.fn(async () => {})
    show({ scale: 'day', editable: true, onTasksChange: save })
    const bar = row('Dig').querySelector('.dz-gantt-bar')
    if (!bar) throw new Error('no bar')
    const at = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: 1 }
    fireEvent.pointerDown(bar, { ...at, clientX: 300, clientY: 0 })
    // One day is 36 px wide. A hand does not stop at once.
    for (let i = 0; i < 4; i++) fireEvent.pointerMove(window, { ...at, clientX: 336, clientY: 0 })
    fireEvent.pointerUp(window, { ...at, buttons: 0, clientX: 336, clientY: 0 })
    expect(datesOf('Dig')).toEqual(['6 Oct 2026', '8 Oct 2026'])
  })
})
