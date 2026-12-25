import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, stop } from '../dot-board/canvas.test.helper'
import { GameStage } from '../game-board/stage'
import { LifeBoard } from '.'

beforeEach(() => vi.useFakeTimers())
afterEach(stop)

const patterns = [
  { name: 'Blinker', rows: ['OOO'] },
  { name: 'Block', rows: ['OO', 'OO'] },
  { name: 'Huge', rows: ['O'.repeat(50)] },
]
const board = () => screen.getByRole('application', { name: 'Game of life' })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const key = (name: string) => fireEvent.keyDown(board(), { key: name })
const line = (container: HTMLElement) => container.querySelector('.dz-game-line')?.textContent
const said = () => screen.getAllByRole('status').map((one) => one.textContent)

const show = (props: Partial<Parameters<typeof LifeBoard>[0]> = {}) =>
  render(<LifeBoard patterns={patterns} defaultPattern="Blinker" columns={9} rows={9} {...props} />)

describe('LifeBoard', () => {
  it('plays at its speed until it is paused', async () => {
    const { container } = show()
    expect(line(container)).toBe('Generation 0, 3 alive')
    press('Play')
    await pass(2.3)
    const reached = Number(line(container)?.match(/\d+/)?.[0])
    expect(reached).toBeGreaterThanOrEqual(14)
    expect(reached).toBeLessThanOrEqual(17)
    press('Pause')
    await pass(1)
    expect(line(container)).toContain(`Generation ${reached},`)
  })

  it('is slow or fast as chosen', async () => {
    const onSpeedChange = vi.fn()
    const { container } = show({ onSpeedChange })
    fireEvent.click(screen.getByRole('radio', { name: 'Slow' }))
    expect(onSpeedChange).toHaveBeenCalledWith('slow')
    press('Play')
    await pass(2.3)
    expect(Number(line(container)?.match(/\d+/)?.[0])).toBeLessThanOrEqual(6)
  })

  it('goes one generation at a press of Step, which also pauses', async () => {
    const onRunningChange = vi.fn()
    const { container } = show({ onRunningChange })
    press('Step')
    expect(line(container)).toBe('Generation 1, 3 alive')
    press('Play')
    press('Step')
    expect(onRunningChange.mock.lastCall).toEqual([false])
    const after = line(container)
    await pass(1)
    expect(line(container)).toBe(after)
  })

  it('comes to rest when nothing changes any more', async () => {
    const onRunningChange = vi.fn()
    const { container } = show({ defaultPattern: 'Block', onRunningChange })
    press('Play')
    await pass(1)
    expect(onRunningChange.mock.calls).toEqual([[true], [false]])
    expect(line(container)).toContain('Generation 0, 4 alive')
  })

  it('is drawn into with arrows and the space bar, and says where', () => {
    const { container } = show({ defaultPattern: '' })
    expect(line(container)).toBe('Generation 0, 0 alive')
    expect(screen.getByText('Draw on the board to begin.')).toBeTruthy()

    key(' ')
    expect(line(container)).toBe('Generation 0, 1 alive')
    expect(said()).toContain('Column 5, row 5, alive.')
    key('ArrowRight')
    expect(said()).toContain('Column 6, row 5, empty.')
    fireEvent.keyDown(board(), { key: ' ', repeat: true })
    expect(line(container)).toBe('Generation 0, 1 alive')
    key(' ')
    key('ArrowLeft')
    key(' ')
    expect(line(container)).toBe('Generation 0, 1 alive')
    // Past the last column is the first again.
    for (let i = 0; i < 5; i++) key('ArrowRight')
    expect(said()).toContain('Column 1, row 5, empty.')
    // Drawing does not start it.
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('is drawn into with the pointer: a drag paints what the first dot became', () => {
    const cells = [
      { column: 0, row: 0 },
      { column: 3, row: 0 },
    ]
    vi.spyOn(GameStage.prototype, 'cellAt').mockImplementation((x) => cells[x] ?? null)
    const { container } = show({ defaultPattern: '' })
    const at = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number) => {
      const event = createEvent[type](board(), { clientX: x, clientY: 0, button: 0 })
      Object.defineProperty(event, 'isPrimary', { value: true })
      fireEvent(board(), event)
    }
    at('pointerDown', 0)
    at('pointerMove', 1)
    at('pointerUp', 1)
    expect(line(container)).toBe('Generation 0, 4 alive')
    // A press on a live cell wipes, also along the way.
    at('pointerDown', 1)
    at('pointerMove', 0)
    at('pointerUp', 0)
    expect(line(container)).toBe('Generation 0, 0 alive')
  })

  it('counts a cell that a drag paints over a second time only once', () => {
    vi.spyOn(GameStage.prototype, 'cellAt').mockImplementation((x) => ({ column: x, row: 4 }))
    const { container } = show()
    const at = (type: 'pointerDown' | 'pointerMove', x: number) => {
      const event = createEvent[type](board(), { clientX: x, clientY: 0, button: 0 })
      Object.defineProperty(event, 'isPrimary', { value: true })
      fireEvent(board(), event)
    }
    at('pointerDown', 0)
    at('pointerMove', 6)
    expect(line(container)).toBe('Generation 0, 7 alive')
  })

  it('clears the board and stops', async () => {
    const { container } = show({ defaultRunning: true })
    await pass(0.5)
    press('Clear')
    expect(line(container)).toContain('Generation 0, 0 alive')
    expect(screen.getByRole('button', { name: 'Play' })).toBeTruthy()
  })

  it('says nothing about running when a board at rest is cleared', () => {
    const onRunningChange = vi.fn()
    show({ onRunningChange })
    press('Clear')
    expect(onRunningChange).not.toHaveBeenCalled()
  })

  it('keeps the first of two patterns with the same name', async () => {
    const again = { name: 'Blinker', rows: ['OO', 'OO'] }
    const { container } = show({ patterns: [...patterns, again] })
    expect(line(container)).toBe('Generation 0, 3 alive')
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: 'Pattern' }))
      await vi.advanceTimersByTimeAsync(50)
    })
    const names = screen.getAllByRole('option').map((option) => option.textContent)
    expect(names).toEqual(['Blinker', 'Block'])
  })

  it.each([
    [true, 27],
    [false, 21],
  ])('plays with edges that wrap: %s', async (wrap, alive) => {
    // A line from edge to edge, whose ends are neighbours only when the edges are.
    const across = [{ name: 'Across', rows: ['O'.repeat(9)] }]
    const { container } = show({ patterns: across, defaultPattern: 'Across', wrap })
    press('Play')
    await pass(0.45)
    expect(line(container)).toBe(`Generation 1, ${alive} alive`)
  })

  it('does not come to rest while someone draws', async () => {
    vi.spyOn(GameStage.prototype, 'cellAt').mockReturnValue({ column: 4, row: 4 })
    const onRunningChange = vi.fn()
    show({ defaultPattern: '', onRunningChange })
    press('Play')
    const at = (type: 'pointerDown' | 'pointerUp') => {
      const event = createEvent[type](board(), { button: 0 })
      Object.defineProperty(event, 'isPrimary', { value: true })
      fireEvent(board(), event)
    }
    at('pointerDown')
    await pass(1)
    expect(onRunningChange.mock.calls).toEqual([[true]])
    at('pointerUp')
    await pass(0.5)
    expect(onRunningChange.mock.calls).toEqual([[true], [false]])
  })

  it('plays on when the keyboard goes elsewhere', () => {
    const onRunningChange = vi.fn()
    show({ onRunningChange })
    render(<button type="button">elsewhere</button>)
    press('Play')
    act(() => screen.getByRole('button', { name: 'elsewhere' }).focus())
    expect(onRunningChange.mock.calls).toEqual([[true]])
  })

  it('offers the patterns that fit, and puts the chosen one on the board', async () => {
    const { container } = show({ defaultPattern: 'Huge' })
    expect(line(container)).toContain('0 alive')
    await act(async () => {
      fireEvent.click(screen.getByRole('combobox', { name: 'Pattern' }))
      await vi.advanceTimersByTimeAsync(50)
    })
    const names = screen.getAllByRole('option').map((option) => option.textContent)
    expect(names).toEqual(['Blinker', 'Block'])
    await act(async () => {
      const block = screen.getByRole('option', { name: 'Block' })
      fireEvent.pointerDown(block, { pointerType: 'mouse' })
      fireEvent.click(block)
      await vi.advanceTimersByTimeAsync(50)
    })
    expect(line(container)).toBe('Generation 0, 4 alive')
  })

  it('stands up to bad data', async () => {
    const { container } = render(
      <LifeBoard
        columns={Number.NaN}
        rows={-1}
        patterns={[null, { rows: ['O'] }, { name: 'ok', rows: ['O'] }] as never}
        defaultPattern="ok"
        speed={'warp' as never}
        defaultRunning
      />,
    )
    await pass(0.5)
    expect(container.textContent).not.toContain('NaN')
    expect(screen.getByRole('radio', { name: 'Medium' }).getAttribute('aria-checked')).toBe('true')
  })

  it('explains the rules in a player, which is made only once that is opened', () => {
    const { container } = show()
    expect(container.querySelector('.dz-player')).toBeNull()
    press('How it works')
    expect(screen.getByRole('group', { name: 'Rules of life' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Step forward' })).toBeTruthy()
  })

  it('has no explanation when the page wants none', () => {
    show({ explain: false })
    expect(screen.queryByRole('button', { name: 'How it works' })).toBeNull()
  })

  it('renders on a server, without buttons that do nothing', () => {
    const html = renderToString(<LifeBoard className="mine" explain={false} />)
    expect(html).toContain('dz-life mine')
    expect(html).toContain('Game of life')
    expect(html).not.toContain('<button')
  })
})
