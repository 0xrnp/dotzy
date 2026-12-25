import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Kanban, type KanbanProps } from '.'

const columns = [
  { key: 'todo', title: 'To do' },
  { key: 'doing', title: 'Doing', limit: 1 },
  { key: 'done', title: 'Done' },
]
const cards = { todo: ['ant', 'bee', 'cat'], doing: ['dog'], done: [] }
const CARD = 40
const WIDTH = 100

const board = (props: Partial<KanbanProps<string>> = {}) => (
  <Kanban
    label="animals"
    columns={columns}
    defaultValue={cards}
    itemKey={(name) => name}
    itemLabel={(name) => name}
    {...props}
  />
)
const inColumn = (title: string) =>
  within(screen.getByRole('list', { name: title }))
    .getAllByRole('listitem')
    .map((card) => card.textContent)
const handle = (name: string) => screen.getByRole('button', { name: `Move ${name}` })
const spoken = () => document.querySelector('[aria-live]')?.textContent
const card = (name: string) => handle(name).closest('li')

const pointer = (type: string, x: number, y: number, pointerType = 'mouse') =>
  new PointerEvent(type, {
    bubbles: true,
    pointerId: 1,
    isPrimary: true,
    pointerType,
    clientX: x,
    clientY: y,
    buttons: type === 'pointerup' ? 0 : 1,
  })
const drag = (from: Element | null, x: number, y: number, pointerType?: string) => {
  act(() => {
    from?.dispatchEvent(pointer('pointerdown', 10, 10, pointerType))
  })
  act(() => {
    window.dispatchEvent(pointer('pointermove', x, y, pointerType))
  })
  act(() => {
    window.dispatchEvent(pointer('pointerup', x, y, pointerType))
  })
}

/** Saves that wait until the test lets them fail, in order. */
const saves: ((error: Error) => void)[] = []
const save = () =>
  new Promise<void>((_, reject) => {
    saves.push(reject)
  })

beforeEach(() => {
  saves.length = 0
  // The test browser lays nothing out: columns stand side by side, and cards below each other.
  const place = (element: HTMLElement) => {
    const list = element.closest<HTMLElement>('[data-sort-list]')
    const at = columns.findIndex(({ key }) => key === list?.dataset.sortList)
    const row = element.dataset.sortRow === undefined ? null : element
    const top = row ? [...(row.parentElement?.children ?? [])].indexOf(row) * CARD : 0
    return new DOMRect(
      Math.max(0, at) * WIDTH,
      top,
      list ? WIDTH : 3 * WIDTH,
      row ? CARD : 5 * CARD,
    )
  }
  const sizes = {
    offsetLeft: 'x',
    offsetTop: 'y',
    offsetWidth: 'width',
    offsetHeight: 'height',
    clientWidth: 'width',
    clientHeight: 'height',
  } as const
  for (const name of Object.keys(sizes) as (keyof typeof sizes)[]) {
    vi.spyOn(HTMLElement.prototype, name, 'get').mockImplementation(function (this: HTMLElement) {
      return place(this)[sizes[name]]
    })
  }
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return place(this)
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

describe('Kanban', () => {
  it('has a named list for each column, and says how full it is', () => {
    render(board())
    expect(inColumn('To do')).toEqual(cards.todo)
    expect(inColumn('Done')).toEqual(['Nothing here'])
    expect(screen.getByText('1 of 1')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Doing', level: 3 })).toBeTruthy()
  })

  it('moves a card with keys past a column that is full', async () => {
    const onValueChange = vi.fn()
    render(board({ onValueChange }))
    act(() => handle('bee').focus())
    await userEvent.keyboard(' {ArrowRight}')
    expect(spoken()).toBe('Done, 1 of 1')
    await userEvent.keyboard(' ')
    expect(inColumn('To do')).toEqual(['ant', 'cat'])
    expect(inColumn('Done')).toEqual(['bee'])
    expect(spoken()).toBe('bee put down. Done, 1 of 1')
    expect(onValueChange).toHaveBeenCalledExactlyOnceWith(
      { todo: ['ant', 'cat'], doing: ['dog'], done: ['bee'] },
      { from: { column: 'todo', index: 1 }, to: { column: 'done', index: 0 } },
    )
    // It is another element now, and still has the focus.
    expect(document.activeElement).toBe(handle('bee'))
  })

  it('goes the other way with the arrows on a page from right to left', async () => {
    render(<div style={{ direction: 'rtl' }}>{board()}</div>)
    act(() => handle('bee').focus())
    await userEvent.keyboard(' {ArrowLeft}')
    expect(spoken()).toBe('Done, 1 of 1')
  })

  it('moves a card with the mouse from anywhere on it, and not into a full column', () => {
    render(board())
    drag(card('ant'), 215, 15)
    expect(inColumn('Done')).toEqual(['ant'])
    drag(card('bee'), 105, 15)
    expect(inColumn('Doing')).toEqual(['dog'])
    expect(inColumn('To do')).toEqual(['bee', 'cat'])
  })

  it('lets a finger scroll the page, except on the handle', () => {
    render(board())
    drag(card('ant'), 215, 15, 'touch')
    expect(inColumn('Done')).toEqual(['Nothing here'])
    drag(handle('ant'), 215, 15, 'touch')
    expect(inColumn('Done')).toEqual(['ant'])
  })

  it('leaves links and buttons on a card alone', () => {
    render(board({ renderItem: (name) => <a href="#there">{name}</a> }))
    drag(screen.getByRole('link', { name: 'ant' }), 215, 15)
    expect(inColumn('Done')).toEqual(['Nothing here'])
  })

  it('puts a card back when its move fails', async () => {
    const onMove = vi.fn(save)
    const onMoveError = vi.fn()
    const onValueChange = vi.fn()
    render(board({ onMove, onMoveError, onValueChange }))
    act(() => handle('bee').focus())
    await userEvent.keyboard(' {ArrowRight} ')
    const move = { from: { column: 'todo', index: 1 }, to: { column: 'done', index: 0 } }
    expect(onMove).toHaveBeenCalledExactlyOnceWith('bee', move)
    expect(card('bee')?.getAttribute('aria-busy')).toBe('true')
    // On its way it stays where it is, and keeps the focus.
    await userEvent.keyboard(' ')
    expect(handle('bee').getAttribute('aria-pressed')).toBe('false')
    // Meanwhile someone moves another card.
    drag(card('ant'), 15, 95)
    expect(inColumn('To do')).toEqual(['cat', 'ant'])
    const error = new Error('no')
    await act(async () => saves[0]?.(error))
    expect(inColumn('To do')).toEqual(['cat', 'bee', 'ant'])
    expect(inColumn('Done')).toEqual(['Nothing here'])
    expect(card('bee')?.getAttribute('aria-busy')).toBeNull()
    expect(spoken()).toBe('bee could not be moved, and is back in To do')
    expect(onMoveError).toHaveBeenCalledExactlyOnceWith(error, 'bee', move)
    expect(onValueChange).toHaveBeenLastCalledWith(
      { todo: ['cat', 'bee', 'ant'], doing: ['dog'], done: [] },
      { from: { column: 'done', index: 0 }, to: { column: 'todo', index: 1 } },
    )
    expect(document.activeElement).toBe(handle('bee'))
  })

  it('puts a card back when saving throws at once, and keeps it when it works', async () => {
    const onMoveError = vi.fn()
    const { unmount } = render(
      board({
        onMoveError,
        onMove: () => {
          throw new Error('offline')
        },
      }),
    )
    act(() => handle('ant').focus())
    await userEvent.keyboard(' {ArrowRight} ')
    expect(inColumn('To do')).toEqual(cards.todo)
    expect(onMoveError).toHaveBeenCalledTimes(1)
    unmount()
    render(board({ onMove: () => Promise.resolve() }))
    act(() => handle('ant').focus())
    await userEvent.keyboard(' {ArrowRight} ')
    expect(inColumn('Done')).toEqual(['ant'])
    expect(card('ant')?.getAttribute('aria-busy')).toBeNull()
  })

  it('keeps a card locked while it is saved again, also after it has just failed', async () => {
    vi.useFakeTimers()
    render(board({ onMove: save, onMoveError: () => {} }))
    const state = () => card('ant')?.getAttribute('data-state')
    drag(card('ant'), 215, 15)
    await act(async () => saves[0]?.(new Error('first')))
    expect(state()).toBe('failed')
    act(() => vi.advanceTimersByTime(1500))
    drag(card('ant'), 215, 15)
    expect(state()).toBe('busy')
    act(() => vi.advanceTimersByTime(1500))
    expect(state()).toBe('busy')
    // The second failure is shown as long as the first one.
    await act(async () => saves[1]?.(new Error('second')))
    act(() => vi.advanceTimersByTime(1500))
    expect(state()).toBe('failed')
    act(() => vi.advanceTimersByTime(1500))
    expect(state()).toBeNull()
  })

  it('waits for anything with a then, such as a query that starts with it', async () => {
    const fails: ((error: unknown) => void)[] = []
    const query = Object.fromEntries([
      ['then', (_: unknown, fail: (error: unknown) => void) => void fails.push(fail)],
    ])
    const onMoveError = vi.fn()
    render(board({ onMove: () => query, onMoveError }))
    drag(card('ant'), 215, 15)
    expect(card('ant')?.getAttribute('aria-busy')).toBe('true')
    await waitFor(() => expect(fails).toHaveLength(1))
    await act(async () => fails[0]?.(new Error('no')))
    expect(inColumn('To do')).toEqual(cards.todo)
    expect(onMoveError).toHaveBeenCalledTimes(1)
  })

  it('tells the page that a move failed, also when the board is gone', async () => {
    const onMoveError = vi.fn()
    const onValueChange = vi.fn()
    const { unmount } = render(board({ onMove: save, onMoveError, onValueChange }))
    drag(card('ant'), 215, 15)
    unmount()
    const error = new Error('late')
    await act(async () => saves[0]?.(error))
    expect(onMoveError).toHaveBeenCalledExactlyOnceWith(error, 'ant', {
      from: { column: 'todo', index: 0 },
      to: { column: 'done', index: 0 },
    })
    // What it knew of the cards is old by now.
    expect(onValueChange).toHaveBeenCalledTimes(1)
  })

  it('leaves a card alone when the mouse is let go over its handle after Escape', async () => {
    render(board())
    act(() => {
      handle('ant').dispatchEvent(pointer('pointerdown', 10, 10))
    })
    act(() => {
      window.dispatchEvent(pointer('pointermove', 20, 20))
    })
    act(() => {
      fireEvent.keyDown(document.body, { key: 'Escape' })
    })
    await act(() => new Promise((done) => setTimeout(done, 20)))
    act(() => {
      window.dispatchEvent(pointer('pointerup', 20, 20))
    })
    fireEvent.click(handle('ant'))
    expect(handle('ant').getAttribute('aria-pressed')).toBe('false')
  })

  it('leaves a card where someone else has put it when its move fails late', async () => {
    const props = {
      onMove: save,
      onMoveError: () => {},
      onValueChange: vi.fn(),
    }
    const { rerender } = render(board({ ...props, value: cards }))
    act(() => handle('ant').focus())
    await userEvent.keyboard(' {ArrowRight} ')
    rerender(board({ ...props, value: { todo: ['bee', 'cat'], doing: ['ant'], done: ['dog'] } }))
    await act(async () => saves[0]?.(new Error('late')))
    expect(props.onValueChange).toHaveBeenCalledTimes(1)
    expect(inColumn('Doing')).toEqual(['ant'])
  })

  it('stays as it is when the page keeps the old value', async () => {
    render(board({ value: cards, onValueChange: () => {} }))
    act(() => handle('ant').focus())
    await userEvent.keyboard(' {ArrowDown} ')
    expect(inColumn('To do')).toEqual(cards.todo)
    await waitFor(() => expect(spoken()).toBe('ant is where it was. To do, 1 of 3'), {
      timeout: 2000,
    })
  })

  it('takes columns without cards, cards with one key, and a column that is too full', () => {
    render(
      board({
        value: { todo: ['ant', 'ant'], doing: ['dog', 'eel', 'ant'], elsewhere: ['fox'] },
        columns: [...columns, { key: 'done', title: 'Done again' }],
      }),
    )
    expect(inColumn('To do')).toEqual(['ant', 'ant'])
    expect(screen.getByText('3 of 1')).toBeTruthy()
    expect(screen.getAllByRole('list')).toHaveLength(3)
  })
})
