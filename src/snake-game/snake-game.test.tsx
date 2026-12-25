import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, stop } from '../dot-board/canvas.test.helper'
import { SnakeGame } from '.'

beforeEach(() => {
  vi.useFakeTimers()
  localStorage.clear()
  // Every bite after the first appears in the top left corner, out of the way.
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(stop)

const board = () => screen.getByRole('application', { name: 'Snake' })
const key = (name: string) => fireEvent.keyDown(board(), { key: name })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const described = () =>
  (board().getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent)
    .join(' ')
const line = (container: HTMLElement) => container.querySelector('.dw-game-line')?.textContent

/** A page that keeps `running` itself, and writes down what it is told. */
function Kept({ calls }: { calls: unknown[] }) {
  const [running, setRunning] = useState(true)
  return (
    <SnakeGame
      running={running}
      onRunningChange={(next) => {
        calls.push(['running', next])
        setRunning(next)
      }}
      onGameOver={(score) => calls.push(['over', score])}
    />
  )
}

describe('SnakeGame', () => {
  it('is played to its end with arrows, keeps the best, and starts again', async () => {
    const onGameOver = vi.fn()
    const { container, unmount } = render(<SnakeGame onGameOver={onGameOver} />)
    expect(described()).toContain('Snake of 3, heading right, at column 6, row 9. Food 5 right.')
    expect(line(container)).toBe('Score 0')

    key('ArrowRight')
    await pass(1.2)
    expect(line(container)).toBe('Score 1Best 1')
    expect(localStorage.getItem('dotwork-snake:walls-medium')).toBe('1')
    expect(screen.getByRole('status').textContent).toBe('Score 1')

    await pass(3)
    expect(onGameOver.mock.calls).toEqual([[1]])
    expect(line(container)).toContain('Game over')
    expect(screen.getByRole('status').textContent).toBe('Game over. Score 1.')

    press('Play again')
    expect(line(container)).toBe('Score 0Best 1')
    expect(described()).toContain('Snake of 3, heading right, at column 6, row 9.')
    await pass(0.5)
    expect(described()).not.toContain('column 6,')

    unmount()
    expect(line(render(<SnakeGame />).container)).toBe('Score 0Best 1')
  })

  it('turns when told, also with WASD', async () => {
    render(<SnakeGame defaultRunning />)
    fireEvent.keyDown(board(), { key: 'w', code: 'KeyW' })
    await pass(0.45)
    expect(described()).toContain('heading up')
    key('ArrowLeft')
    await pass(0.15)
    expect(described()).toContain('heading left')
  })

  it('says when the best is beaten, and not in the very first game', async () => {
    // After the first bite, the next one straight ahead, so that the score goes to 2.
    const [columns, rows, length] = [17, 17, 4]
    const ahead = 8 * columns + 12
    const twice = () =>
      vi.mocked(Math.random).mockReturnValueOnce((ahead - length) / (columns * rows - length))

    twice()
    const first = render(<SnakeGame storageKey={null} defaultRunning />)
    await pass(4)
    expect(line(first.container)).toContain('Score 2Best 2')
    expect(line(first.container)).not.toContain('A new best')
    expect(localStorage).toHaveLength(0)
    first.unmount()

    localStorage.setItem('dotwork-snake:walls-medium', '1')
    twice()
    const second = render(<SnakeGame defaultRunning />)
    await pass(4)
    expect(line(second.container)).toContain('Score 2Best 2')
    expect(line(second.container)).toContain('A new best')
  })

  it('does not write a lower score over the best', async () => {
    localStorage.setItem('dotwork-snake:walls-medium', '5')
    const { container } = render(<SnakeGame defaultRunning />)
    await pass(1)
    expect(line(container)).toBe('Score 1Best 5')
    expect(localStorage.getItem('dotwork-snake:walls-medium')).toBe('5')
  })

  it('takes a stored best that is no number as none', () => {
    localStorage.setItem('dotwork-snake:walls-medium', '12.5')
    expect(line(render(<SnakeGame />).container)).toBe('Score 0')
  })

  it('keeps a best for each way to play, and starts anew when the rules change', async () => {
    localStorage.setItem('dotwork-snake:open-medium', '7')
    const onWallsChange = vi.fn()
    const onSpeedChange = vi.fn()
    const { container } = render(
      <SnakeGame onWallsChange={onWallsChange} onSpeedChange={onSpeedChange} />,
    )
    press('Start')
    await pass(1.2)
    fireEvent.click(screen.getByRole('switch', { name: 'Walls' }))
    expect(onWallsChange).toHaveBeenCalledWith(false)
    expect(line(container)).toBe('Score 0Best 7')
    expect(board().hasAttribute('data-open')).toBe(true)
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()

    // Without walls it goes round and round.
    press('Start')
    await pass(6)
    expect(line(container)).not.toContain('Game over')

    const before = line(container)
    fireEvent.click(screen.getByRole('radio', { name: 'Fast' }))
    expect(onSpeedChange).toHaveBeenCalledWith('fast')
    expect(before).toContain('Score 1')
    expect(line(container)).toContain('Score 1')
  })

  it('goes on with the same game at a new speed', async () => {
    const onGameOver = vi.fn()
    const onRunningChange = vi.fn()
    const { container } = render(
      <SnakeGame defaultRunning onGameOver={onGameOver} onRunningChange={onRunningChange} />,
    )
    await pass(1)
    expect(line(container)).toBe('Score 1Best 1')
    fireEvent.click(screen.getByRole('radio', { name: 'Fast' }))
    expect(line(container)).toContain('Score 1')
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
    expect(onRunningChange).not.toHaveBeenCalled()
    expect(onGameOver).not.toHaveBeenCalled()
  })

  it('counts a game for the slowest speed it was played at', async () => {
    // After the first bite, the next one straight ahead, so that the score goes to 2.
    const [columns, rows, length] = [17, 17, 4]
    const ahead = 8 * columns + 12
    vi.mocked(Math.random).mockReturnValueOnce((ahead - length) / (columns * rows - length))
    localStorage.setItem('dotwork-snake:walls-fast', '5')

    const { container } = render(<SnakeGame defaultSpeed="slow" defaultRunning />)
    await pass(1)
    expect(line(container)).toBe('Score 1Best 1')
    fireEvent.click(screen.getByRole('radio', { name: 'Fast' }))
    await pass(2)
    expect(line(container)).toContain('Score 2Best 2')
    expect(localStorage.getItem('dotwork-snake:walls-slow')).toBe('2')
    expect(localStorage.getItem('dotwork-snake:walls-fast')).toBe('5')
  })

  it('ends the game when the walls change, and waits for a start', async () => {
    const calls: unknown[] = []
    const { container } = render(<Kept calls={calls} />)
    await pass(1)
    fireEvent.click(screen.getByRole('switch', { name: 'Walls' }))
    expect(calls).toEqual([
      ['over', 1],
      ['running', false],
    ])
    expect(line(container)).toBe('Score 0')
    await pass(1)
    expect(described()).toContain('column 6,')
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()

    // A game that nobody has played ends without a word.
    fireEvent.click(screen.getByRole('switch', { name: 'Walls' }))
    expect(calls).toHaveLength(2)
  })

  it('is faster when fast', async () => {
    const column = () => Number(described().match(/column (\d+)/)?.[1])
    render(<SnakeGame columns={40} defaultSpeed="slow" defaultRunning />)
    const start = column()
    await pass(1)
    const slow = column() - start
    fireEvent.click(screen.getByRole('radio', { name: 'Fast' }))
    await pass(1)
    expect(column() - start).toBeGreaterThan(slow + 3)
  })

  it('leaves the choices to the page that wants none of them', () => {
    render(<SnakeGame settings={false} />)
    expect(screen.queryByRole('switch')).toBeNull()
    expect(screen.queryByRole('radio')).toBeNull()
  })

  it('stands up to a board that cannot be played', async () => {
    const { container } = render(
      <SnakeGame columns={Number.NaN} rows={1} speed={'warp' as never} defaultRunning />,
    )
    await pass(0.5)
    expect(described()).toMatch(/Snake of 3, heading right, at column \d+, row \d+/)
    expect(container.textContent).not.toContain('NaN')
  })

  it('renders on a server', () => {
    const html = renderToString(<SnakeGame label="Schlange" className="mine" />)
    expect(html).toContain('dw-game dw-snake mine')
    expect(html).toContain('Schlange')
    expect(html).not.toContain('<button')
  })
})
