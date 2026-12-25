import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { pass, stop } from '../dot-board/canvas.test.helper'
import { Dotwork } from '../look/provider'
import { GameBoard, type GameBoardProps, type GameInput, type GameKey } from '.'
import { cellsTo, countOf, GameStage } from './stage'

beforeEach(() => vi.useFakeTimers())
afterEach(stop)

/** A board that remembers every step. */
function setup(props: Partial<GameBoardProps> = {}) {
  const steps: GameInput[] = []
  const onStep = vi.fn((_: unknown, input: GameInput): unknown => {
    steps.push(input)
    return true
  })
  const onRunningChange = vi.fn()
  const view = render(
    <GameBoard rate={10} onStep={onStep} onRunningChange={onRunningChange} {...props} />,
  )
  const board = () => screen.getByRole('application')
  const pressed = () => steps.flatMap((step) => step.keys.pressed)
  return { ...view, steps, pressed, onStep, onRunningChange, board }
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const key = (element: Element, key: string, more: object = {}) =>
  fireEvent.keyDown(element, { key, ...more })

type PointerType = 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel'

/** The first finger, or the mouse, on the board. The test browser does not say which is first. */
function point(element: Element, type: PointerType, x: number, y: number, more: object = {}) {
  const event = createEvent[type](element, { clientX: x, clientY: y, button: 0 })
  const sent = { isPrimary: true, pointerType: 'touch', ...more }
  Object.defineProperties(
    event,
    Object.fromEntries(Object.entries(sent).map(([name, value]) => [name, { value }])),
  )
  fireEvent(element, event)
}

/** A screen that one can scroll away from. */
function fakeSight() {
  let see: (isIntersecting: boolean) => void = () => {}
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(notify: (entries: object[]) => void, options?: { threshold?: unknown }) {
        // The board of dots watches as well, and only the frame asks for shares.
        if (options?.threshold) see = (isIntersecting) => notify([{ isIntersecting }])
      }
      observe() {}
      disconnect() {}
    },
  )
  return (visible: boolean) => act(() => see(visible))
}

function EndsAtOnce({ onRestart }: { onRestart: () => void }) {
  const [over, setOver] = useState(false)
  return (
    <GameBoard
      defaultRunning
      score={3}
      over={over}
      onStep={() => {
        setOver(true)
        return false
      }}
      onRestart={() => {
        onRestart()
        setOver(false)
      }}
    />
  )
}

/** A game that the page ends at a press. */
function Ended({ onPressed }: { onPressed: (keys: readonly GameKey[]) => void }) {
  const [over, setOver] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOver(true)}>
        end
      </button>
      <GameBoard
        defaultRunning
        over={over}
        onStep={(_, { keys }) => onPressed(keys.pressed)}
        onRestart={() => setOver(false)}
      />
    </>
  )
}

describe('GameBoard', () => {
  it('waits for a start, then steps at its rate until it is paused', async () => {
    const { onStep, board } = setup()
    await pass(1)
    expect(onStep).not.toHaveBeenCalled()

    press('Start')
    expect(document.activeElement).toBe(board())
    await pass(1.25)
    expect(onStep.mock.calls.length).toBeGreaterThanOrEqual(9)
    expect(onStep.mock.calls.length).toBeLessThanOrEqual(11)
    expect(onStep.mock.calls[0]?.[1].dt).toBe(0.1)

    press('Pause')
    const { length } = onStep.mock.calls
    await pass(1)
    expect(onStep).toHaveBeenCalledTimes(length)
    expect(screen.getByRole('button', { name: 'Resume' })).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Paused')
  })

  it('takes keys on the board only, and leaves those of the browser alone', async () => {
    const { pressed, board } = setup()
    expect(fireEvent.keyDown(document.body, { key: 'ArrowUp' })).toBe(true)
    expect(key(board(), 'ArrowUp', { ctrlKey: true })).toBe(true)
    expect(key(board(), 'ArrowUp', { metaKey: true })).toBe(true)
    expect(key(board(), 'Enter', { altKey: true })).toBe(true)
    expect(key(board(), 'Enter', { keyCode: 229 })).toBe(true)
    await pass(1)
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()

    // A direction starts it, and is the first thing it hears.
    expect(key(board(), 'ArrowUp')).toBe(false)
    await pass(0.4)
    expect(pressed()).toEqual(['up'])
    key(board(), 'ArrowUp', { repeat: true })
    key(board(), 'a', { code: 'KeyA' })
    key(board(), 'ArrowDown')
    await pass(0.1)
    expect(pressed()).toEqual(['up', 'left', 'down'])
  })

  it('says which keys are held', async () => {
    const { steps, board } = setup({ defaultRunning: true })
    key(board(), 'ArrowRight')
    await pass(0.15)
    expect(steps.at(-1)?.keys.held.has('right')).toBe(true)
    fireEvent.keyUp(board(), { key: 'ArrowRight' })
    expect(steps.at(-1)?.keys.held.has('right')).toBe(false)
  })

  it('holds a key by its place, until it is let go on the board or a control of it', async () => {
    const onKeyUp = vi.fn()
    const { steps, board } = setup({
      defaultRunning: true,
      actions: <button type="button">more</button>,
      onKeyUp,
    })
    const held = () => [...(steps.at(-1)?.keys.held ?? [])]
    key(board(), 'ArrowRight', { code: 'ArrowRight' })
    key(board(), 'd', { code: 'KeyD' })
    await pass(0.15)
    fireEvent.keyUp(board(), { key: 'd', code: 'KeyD' })
    expect(held()).toEqual(['right'])
    const more = screen.getByRole('button', { name: 'more' })
    act(() => more.focus())
    fireEvent.keyUp(more, { key: 'ArrowRight', code: 'ArrowRight' })
    expect(held()).toEqual([])
    expect(onKeyUp).toHaveBeenCalledTimes(2)
  })

  it('starts and pauses with Enter, P and the space bar, once for a held key', async () => {
    const { board, onRunningChange } = setup()
    key(board(), 'Enter')
    key(board(), 'Enter', { repeat: true })
    key(board(), 'p')
    key(board(), 'p', { repeat: true })
    key(board(), ' ')
    key(board(), ' ', { repeat: true })
    expect(onRunningChange.mock.calls).toEqual([[true], [false], [true]])
  })

  it('gives the space bar to the game while it runs, if the game has an action', async () => {
    const { board, pressed, onRunningChange } = setup({ actionLabel: 'Jump' })
    key(board(), ' ')
    key(board(), ' ')
    await pass(0.4)
    expect(pressed()).toEqual(['action'])
    expect(onRunningChange).toHaveBeenCalledTimes(1)
  })

  it('lets the page keep a key for itself', async () => {
    const onPress = vi.fn((pressed: GameKey) => pressed === 'left')
    const { board, pressed, onRunningChange } = setup({ onPress })
    key(board(), 'ArrowLeft')
    key(board(), 'ArrowLeft', { repeat: true })
    expect(onPress).toHaveBeenCalledTimes(2)
    expect(onRunningChange).not.toHaveBeenCalled()
    key(board(), 'ArrowRight')
    await pass(0.4)
    expect(pressed()).toEqual(['right'])
  })

  it('asks the page about the space bar before it starts or pauses', async () => {
    const onPress = vi.fn((pressed: GameKey) => pressed === 'action')
    const { board, onRunningChange } = setup({ onPress })
    key(board(), ' ')
    key(board(), ' ', { repeat: true })
    expect(onPress.mock.calls).toEqual([['action']])
    expect(onRunningChange).not.toHaveBeenCalled()
    key(board(), 'Enter')
    expect(onRunningChange).toHaveBeenCalledWith(true)
  })

  it('stops at once when a step says so', async () => {
    const onStep = vi.fn(() => false)
    const { onRunningChange } = setup({ onStep, rate: 60 })
    press('Start')
    await pass(1)
    expect(onStep).toHaveBeenCalledTimes(1)
    expect(onRunningChange.mock.calls).toEqual([[true], [false]])
    press('Resume')
    await pass(1)
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('stops a game whose step throws, tells somebody, and leaves the page moving', async () => {
    const error = new Error('broken game')
    const report = vi.fn()
    vi.stubGlobal('reportError', report)
    const bad = vi.fn(() => {
      throw error
    })
    const first = setup({ onStep: bad })
    press('Start')
    await pass(1)
    expect(bad).toHaveBeenCalledTimes(1)
    expect(report).toHaveBeenCalledWith(error)
    first.unmount()
    const next = setup({ defaultRunning: true })
    await pass(0.5)
    expect(next.onStep).toHaveBeenCalled()
  })

  it('survives a description and a drawing that throw', () => {
    const report = vi.fn()
    vi.stubGlobal('reportError', report)
    setup({
      describe: () => {
        throw new Error('no words')
      },
      onDraw: () => {
        throw new Error('no picture')
      },
    })
    expect(report).toHaveBeenCalled()
    expect(screen.getByRole('button', { name: 'Start' })).toBeTruthy()
  })

  it('ends a game, and does not start the next one with the key that was meant for this', async () => {
    const restart = vi.fn()
    render(<EndsAtOnce onRestart={restart} />)
    await pass(0.3)
    expect(screen.getByRole('status').textContent).toBe('Game over. Score 3.')
    const board = screen.getByRole('application')
    key(board, 'ArrowUp')
    key(board, 'Enter')
    expect(restart).not.toHaveBeenCalled()
    await pass(0.5)
    key(board, 'ArrowUp')
    expect(restart).not.toHaveBeenCalled()
    press('Play again')
    expect(restart).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Pause' })).toBeTruthy()
  })

  it('gives the arrows back to the page once a game is over', async () => {
    const onPress = vi.fn((pressed: GameKey) => pressed === 'left')
    const { board } = setup({ over: true, onPress })
    // A press at the moment it ended was still meant for the game.
    expect(key(board(), 'ArrowDown')).toBe(false)
    await pass(0.5)
    expect(key(board(), 'ArrowDown')).toBe(true)
    expect(key(board(), 'ArrowLeft')).toBe(false)
  })

  it('says that a game was won', () => {
    setup({ over: true, won: true })
    expect(screen.getByRole('status').textContent).toContain('You won')
  })

  it('pauses when it leaves the screen, the tab or the keyboard', async () => {
    const see = fakeSight()
    const { board, onRunningChange } = setup()
    render(<button type="button">elsewhere</button>)
    const running = () => onRunningChange.mock.lastCall?.[0]

    press('Start')
    see(false)
    expect(running()).toBe(false)
    see(true)
    // It waits for the player.
    expect(running()).toBe(false)

    press('Resume')
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    act(() => void document.dispatchEvent(new Event('visibilitychange')))
    expect(running()).toBe(false)
    hidden.mockReturnValue(false)

    press('Resume')
    act(() => screen.getByRole('button', { name: 'Pause' }).focus())
    expect(running()).toBe(true)
    act(() => board().focus())
    act(() => screen.getByRole('button', { name: 'elsewhere' }).focus())
    expect(running()).toBe(false)
  })

  it('only holds still while unseen, when it is not to pause', async () => {
    const see = fakeSight()
    const { onStep, onRunningChange } = setup({ pauseOnLeave: false, defaultRunning: true })
    await pass(0.5)
    see(false)
    const { length } = onStep.mock.calls
    await pass(1)
    expect(onStep).toHaveBeenCalledTimes(length)
    expect(onRunningChange).not.toHaveBeenCalled()
    see(true)
    await pass(0.5)
    expect(onStep.mock.calls.length).toBeGreaterThan(length)
  })

  it('starts by itself when it is seen, once', async () => {
    const see = fakeSight()
    const { onRunningChange } = setup({ autoStart: true })
    expect(onRunningChange).not.toHaveBeenCalled()
    see(true)
    expect(onRunningChange.mock.calls).toEqual([[true]])
    press('Pause')
    see(false)
    see(true)
    expect(onRunningChange.mock.calls).toEqual([[true], [false]])
  })

  it.each(['off', 'calm'] as const)(
    'does not start by itself in %s motion, and says so',
    (motion) => {
      const see = fakeSight()
      const onRunningChange = vi.fn()
      render(
        <Dotwork motion={motion}>
          <GameBoard autoStart onRunningChange={onRunningChange} />
        </Dotwork>,
      )
      see(true)
      expect(onRunningChange).not.toHaveBeenCalled()
      expect(screen.getByText('Motion is reduced, so it does not start by itself.')).toBeTruthy()
      press('Start')
      expect(onRunningChange).toHaveBeenCalledWith(true)
    },
  )

  it('keeps still while the page holds it', async () => {
    const { onStep, rerender } = setup({ defaultRunning: true, paused: true })
    await pass(1)
    expect(onStep).not.toHaveBeenCalled()
    rerender(<GameBoard rate={10} onStep={onStep} defaultRunning />)
    await pass(0.5)
    expect(onStep).toHaveBeenCalled()
  })

  it('leaves `running` to the page that keeps it', async () => {
    const { onStep, onRunningChange } = setup({ running: false })
    press('Start')
    await pass(1)
    expect(onRunningChange).toHaveBeenCalledWith(true)
    expect(onStep).not.toHaveBeenCalled()
  })

  it('steps again after it came to rest, when the page starts it anew', async () => {
    const onStep = vi.fn(() => false)
    const { rerender } = render(<GameBoard running onStep={onStep} />)
    await pass(1)
    expect(onStep).toHaveBeenCalledTimes(1)
    rerender(<GameBoard running={false} onStep={onStep} />)
    rerender(<GameBoard running onStep={onStep} />)
    await pass(1)
    expect(onStep).toHaveBeenCalledTimes(2)
  })

  it('says where things are, and again when it pauses', async () => {
    let place = 1
    const { board } = setup({
      describe: () => `The spark is at ${place}.`,
      onStep: () => {
        place++
      },
    })
    const described = () =>
      board()
        .getAttribute('aria-describedby')
        ?.split(' ')
        .map((id) => document.getElementById(id)?.textContent)
        .join(' ')
    expect(described()).toContain('The spark is at 1.')
    press('Start')
    await pass(0.4)
    expect(described()).toContain(`The spark is at ${place}.`)
    press('Pause')
    expect(screen.getByRole('status').textContent).toBe(`Paused. The spark is at ${place}.`)
  })

  it('announces a new score while it runs', () => {
    const { rerender } = setup({ score: 0, defaultRunning: true })
    rerender(<GameBoard score={1200} defaultRunning />)
    expect(screen.getByRole('status').textContent).toBe('Score 1,200')
  })

  it('steers with a swipe and starts with a tap, when the pointer is on the board', async () => {
    vi.spyOn(GameStage.prototype, 'cellAt').mockReturnValue({ column: 2, row: 3 })
    const { board, pressed, steps } = setup()
    const at = (type: 'pointerDown' | 'pointerMove' | 'pointerUp', x: number, y: number) => {
      const event = createEvent[type](board(), { clientX: x, clientY: y, button: 0 })
      // The test browser does not say that the first finger is the first one.
      Object.defineProperty(event, 'isPrimary', { value: true })
      fireEvent(board(), event)
    }
    at('pointerDown', 100, 100)
    at('pointerUp', 103, 101)
    await pass(0.4)
    expect(steps.at(-1)?.pointer).toEqual({ column: 2, row: 3, down: false })
    at('pointerDown', 100, 100)
    at('pointerMove', 100, 90)
    at('pointerMove', 100, 60)
    at('pointerMove', 140, 62)
    at('pointerUp', 140, 62)
    await pass(0.2)
    expect(pressed()).toEqual(['up', 'right'])
  })

  it('leaves a finger that moves over a resting board to the page', async () => {
    vi.spyOn(GameStage.prototype, 'cellAt').mockReturnValue({ column: 2, row: 3 })
    const { board, pressed, onRunningChange } = setup()
    point(board(), 'pointerDown', 100, 200)
    point(board(), 'pointerMove', 100, 100)
    // Where there is nothing to scroll the release comes all the same, and it is no tap.
    point(board(), 'pointerUp', 100, 100)
    expect(onRunningChange).not.toHaveBeenCalled()

    press('Start')
    point(board(), 'pointerDown', 100, 200)
    point(board(), 'pointerMove', 100, 100)
    point(board(), 'pointerUp', 100, 100)
    await pass(0.4)
    expect(pressed()).toEqual(['up'])
  })

  it('brings a board that cannot be seen into view when it is started', () => {
    const see = fakeSight()
    const scroll = vi.spyOn(HTMLElement.prototype, 'scrollIntoView')
    const { board } = setup()
    see(true)
    press('Start')
    press('Pause')
    expect(scroll).not.toHaveBeenCalled()
    see(false)
    press('Resume')
    expect(scroll.mock.contexts).toEqual([board()])
    expect(scroll).toHaveBeenCalledWith({
      block: 'nearest',
      inline: 'nearest',
      behavior: 'instant',
    })
  })

  it('draws with the pointer instead, over every dot that it passes', () => {
    const cells = [
      { column: 0, row: 0 },
      { column: 3, row: 1 },
    ]
    vi.spyOn(GameStage.prototype, 'cellAt').mockImplementation((x) => cells[x] ?? null)
    const onPointer = vi.fn()
    const { board, onRunningChange } = setup({ onPointer })
    for (const [type, x] of [
      ['pointerDown', 0],
      ['pointerMove', 1],
      ['pointerUp', 1],
    ] as const) {
      const event = createEvent[type](board(), { clientX: x, clientY: 0, button: 0 })
      Object.defineProperty(event, 'isPrimary', { value: true })
      fireEvent(board(), event)
    }
    expect(onPointer.mock.calls.map(([, first]) => first)).toEqual([true, false, false, false])
    expect(onPointer.mock.calls.map(([at]) => [at.column, at.row])).toEqual([
      [0, 0],
      [1, 0],
      [2, 1],
      [3, 1],
    ])
    expect(onRunningChange).not.toHaveBeenCalled()
  })

  it('waits with the dot of a finger until it lifts or goes sideways', () => {
    vi.spyOn(GameStage.prototype, 'cellAt').mockImplementation((x, y) => ({
      column: Math.floor(x / 20),
      row: Math.floor(y / 20),
    }))
    const onPointer = vi.fn()
    const { board } = setup({ onPointer })
    const drawn = () => onPointer.mock.calls.map(([at, first]) => [at.column, at.row, first])

    // Up or down scrolls the page. Also where there is nothing to scroll, nothing is drawn.
    point(board(), 'pointerDown', 10, 100)
    point(board(), 'pointerMove', 14, 60)
    point(board(), 'pointerMove', 90, 60)
    point(board(), 'pointerUp', 90, 60)
    point(board(), 'pointerDown', 10, 100)
    point(board(), 'pointerCancel', 10, 100)
    expect(drawn()).toEqual([])

    point(board(), 'pointerDown', 10, 10)
    point(board(), 'pointerMove', 14, 8)
    expect(drawn()).toEqual([])
    point(board(), 'pointerUp', 14, 8)
    expect(drawn()).toEqual([[0, 0, true]])

    onPointer.mockClear()
    point(board(), 'pointerDown', 10, 10)
    point(board(), 'pointerMove', 25, 12)
    point(board(), 'pointerMove', 30, 50)
    point(board(), 'pointerUp', 30, 50)
    expect(drawn()).toEqual([
      [0, 0, true],
      [1, 0, false],
      [1, 1, false],
      [1, 2, false],
    ])

    onPointer.mockClear()
    point(board(), 'pointerDown', 10, 10, { pointerType: 'pen' })
    expect(drawn()).toEqual([[0, 0, true]])
  })

  it('steers with large buttons, at the press and from a keyboard', async () => {
    const { pressed } = setup({ actionLabel: 'Jump', defaultRunning: true })
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Up' }), { button: 0 })
    // The click that follows a press of a pointer must not steer a second time.
    fireEvent.click(screen.getByRole('button', { name: 'Up' }), { detail: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Left' }), { detail: 0 })
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Jump' }), { button: 0 })
    await pass(0.4)
    expect(pressed()).toEqual(['up', 'left', 'action'])
  })

  it('makes up only a few steps after a slow frame', () => {
    const frames: FrameRequestCallback[] = []
    vi.stubGlobal('requestAnimationFrame', (frame: FrameRequestCallback) => frames.push(frame))
    const { onStep, unmount } = setup({ defaultRunning: true, rate: 60 })
    // A tenth of a second is the most that the loop hands on, and six steps at this rate.
    act(() => frames.shift()?.(performance.now() + 100))
    expect(onStep).toHaveBeenCalledTimes(4)
    unmount()
    // The loop is shared, so it is let come to rest.
    for (const frame of frames.splice(0)) frame(performance.now())
  })

  it('forgets the held keys when the keyboard leaves', async () => {
    const { steps, board } = setup({ defaultRunning: true, pauseOnLeave: false })
    render(<button type="button">elsewhere</button>)
    act(() => board().focus())
    key(board(), 'ArrowRight')
    act(() => screen.getByRole('button', { name: 'elsewhere' }).focus())
    await pass(0.15)
    expect(steps.at(-1)?.keys.held.size).toBe(0)
  })

  it('stops a game that started by itself when motion is reduced', () => {
    const see = fakeSight()
    const onRunningChange = vi.fn()
    const game = (motion: 'lively' | 'off') => (
      <Dotwork motion={motion}>
        <GameBoard autoStart onRunningChange={onRunningChange} />
      </Dotwork>
    )
    const { rerender } = render(game('lively'))
    see(true)
    rerender(game('off'))
    expect(onRunningChange.mock.calls).toEqual([[true], [false]])
  })

  it('does not give a new game the keys of the one before', async () => {
    const pressed: GameKey[] = []
    render(<Ended onPressed={(keys) => pressed.push(...keys)} />)
    key(screen.getByRole('application'), 'ArrowUp')
    press('end')
    press('Play again')
    await pass(0.5)
    expect(pressed).toEqual([])
  })

  it('listens to the first finger only', async () => {
    const { board, pressed } = setup({ defaultRunning: true })
    const second = { isPrimary: false }
    point(board(), 'pointerDown', 100, 100)
    point(board(), 'pointerDown', 200, 200, second)
    point(board(), 'pointerMove', 200, 100, second)
    point(board(), 'pointerUp', 200, 100, second)
    point(board(), 'pointerMove', 100, 140)
    await pass(0.4)
    expect(pressed()).toEqual(['down'])
  })

  it('drops a swipe that the browser takes over', async () => {
    const { board, pressed } = setup({ defaultRunning: true })
    point(board(), 'pointerDown', 100, 100)
    point(board(), 'pointerCancel', 100, 100)
    point(board(), 'pointerMove', 100, 40)
    await pass(0.4)
    expect(pressed()).toEqual([])
  })

  it('keeps the keyboard where it is at a press of the mouse on its buttons', () => {
    setup()
    for (const name of ['Start', 'Up']) {
      expect(fireEvent.mouseDown(screen.getByRole('button', { name }))).toBe(false)
    }
  })

  it('has no large buttons when the page wants none', () => {
    setup({ pad: false })
    expect(screen.queryByRole('button', { name: 'Up' })).toBeNull()
  })

  it('takes words of another language, and a name', () => {
    setup({ label: 'Jagd', labels: { start: 'Los', score: 'Punkte', keys: '' }, score: 2 })
    expect(screen.getByRole('application', { name: 'Jagd' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Los' })).toBeTruthy()
    expect(screen.getByText('Punkte')).toBeTruthy()
  })

  it('stands up to bad numbers', async () => {
    const { onStep, container } = setup({
      columns: Number.NaN,
      rows: -4,
      size: Number.POSITIVE_INFINITY,
      rate: Number.NaN,
      score: Number.NaN,
      best: Number.POSITIVE_INFINITY,
      defaultRunning: true,
    })
    await pass(0.5)
    expect(onStep).toHaveBeenCalled()
    expect(container.textContent).not.toMatch(/NaN|Infinity|∞|Score|Best/)
    expect([Number.NaN, 0, -1, 7.9, 1e9].map((n) => countOf(n, 16))).toEqual([16, 16, 16, 7, 120])
  })

  it('has the grid and no dead buttons in the HTML of a server', () => {
    const html = renderToString(<GameBoard label="Spark chase" className="mine" />)
    expect(html).toContain('dw-game mine')
    expect(html).toContain('Spark chase')
    expect(html).toContain('aspect-ratio')
    expect(html).not.toContain('<button')
    expect(html).not.toContain('tabindex')
  })
})

it('leaves no hole between two places of a fast drag', () => {
  expect(cellsTo({ column: 0, row: 0 }, { column: 0, row: 0 })).toEqual([])
  expect(cellsTo({ column: 2, row: 2 }, { column: 0, row: 6 })).toEqual([
    { column: 2, row: 3 },
    { column: 1, row: 4 },
    { column: 1, row: 5 },
    { column: 0, row: 6 },
  ])
})
