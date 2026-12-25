import { type ReactNode, useEffect, useRef, useState } from 'react'
import {
  GameBoard,
  type GameBoardLabels,
  type GameBoardProps,
  type GameScreen,
} from '../game-board'
import { save, useSaved } from '../look/saved'
import { Switch } from '../switch'
import { SegmentedControl } from '../toggle'
import { clearAhead, move, newSnake, type Snake, turn } from './snake'
import './snake-game.css'

export type SnakeSpeed = 'slow' | 'medium' | 'fast'

export interface SnakeGameLabels extends GameBoardLabels {
  speed: string
  slow: string
  medium: string
  fast: string
  walls: string
  newBest: string
  /** Where things are, for screen readers. `clear` is null when nothing is ever in the way. */
  describe: (state: {
    length: number
    way: 'up' | 'down' | 'left' | 'right'
    column: number
    row: number
    food: { across: number; down: number } | null
    clear: number | null
  }) => string
}

export interface SnakeGameProps
  extends Omit<
    GameBoardProps,
    | 'actions'
    | 'actionLabel'
    | 'best'
    | 'cursor'
    | 'describe'
    | 'labels'
    | 'onDraw'
    | 'onPointer'
    | 'onPress'
    | 'onRestart'
    | 'onStep'
    | 'open'
    | 'over'
    | 'rate'
    | 'score'
    | 'won'
  > {
  /** Dots from left to right, from 6 to 40. */
  columns?: number | undefined
  /** Dots from top to bottom, from 6 to 40. */
  rows?: number | undefined
  /** How fast the snake moves. Give it to keep the speed yourself. A game goes on through a change. */
  speed?: SnakeSpeed | undefined
  /** Where `speed` starts, when the component keeps it. */
  defaultSpeed?: SnakeSpeed | undefined
  /** Called with the new `speed`. */
  onSpeedChange?: ((speed: SnakeSpeed) => void) | undefined
  /**
   * The edge ends the game. Without walls the snake comes back on the other side. A change ends the
   * game that is on.
   */
  walls?: boolean | undefined
  /** Where `walls` starts, when the component keeps it. */
  defaultWalls?: boolean | undefined
  /** Called with the new `walls`. */
  onWallsChange?: ((walls: boolean) => void) | undefined
  /** Lets the player choose the speed and the walls. */
  settings?: boolean | undefined
  /**
   * Where the browser keeps the best score, one for each speed and kind of wall. A game counts for
   * the slowest speed it was played at. `null` keeps none.
   */
  storageKey?: string | null | undefined
  /** Called when a game ends. */
  onGameOver?: ((score: number) => void) | undefined
  labels?: Partial<SnakeGameLabels> | undefined
}

const RATES: Record<SnakeSpeed, number> = { slow: 6, medium: 9, fast: 13 }
const SPEEDS = ['slow', 'medium', 'fast'] as const
const slower = (played: SnakeSpeed | null, chosen: SnakeSpeed) =>
  played && RATES[played] < RATES[chosen] ? played : chosen

const WORDS = {
  speed: 'Speed',
  slow: 'Slow',
  medium: 'Medium',
  fast: 'Fast',
  walls: 'Walls',
  newBest: 'A new best',
  start: 'Start',
  resume: 'Resume',
  paused: 'Paused',
  describe: ({ length, way, column, row, food, clear }) => {
    const toFood = food
      ? [
          food.across ? `${Math.abs(food.across)} ${food.across > 0 ? 'right' : 'left'}` : '',
          food.down ? `${Math.abs(food.down)} ${food.down > 0 ? 'down' : 'up'}` : '',
        ]
          .filter(Boolean)
          .join(' and ')
      : ''
    return [
      `Snake of ${length}, heading ${way}, at column ${column}, row ${row}.`,
      toFood ? `Food ${toFood}.` : '',
      clear === null ? '' : `${clear} clear ahead.`,
    ]
      .filter(Boolean)
      .join(' ')
  },
} satisfies Partial<SnakeGameLabels>

const sizeOf = (n: number) => (Number.isFinite(n) ? Math.min(40, Math.max(6, Math.floor(n))) : 17)

/** What the browser kept, if it is a score at all. */
const scoreFrom = (text: string | null) => {
  const n = Number(text)
  return Number.isSafeInteger(n) && n > 0 ? n : 0
}

/** A game on the board, and what belongs to it alone. */
interface Game {
  snake: Snake
  /** It has taken a step. */
  moved: boolean
  /** The slowest speed it has taken a step at. */
  pace: SnakeSpeed | null
  score: number
  steps: number
  /** How far down the body each swallowed bite is. */
  bites: number[]
  /** The best score there was for its pace, before this game. */
  toBeat: number
}

const newGame = (columns: number, rows: number, walls: boolean): Game => ({
  snake: newSnake({ columns, rows, walls }),
  moved: false,
  pace: null,
  score: 0,
  steps: 0,
  bites: [],
  toBeat: 0,
})

/** Snake, complete: speed, walls or none, and a best score that the browser keeps. */
export function SnakeGame({
  columns = 17,
  rows = 17,
  speed: ownSpeed,
  defaultSpeed = 'medium',
  onSpeedChange,
  walls: ownWalls,
  defaultWalls = true,
  onWallsChange,
  settings = true,
  storageKey = 'dotwork-snake',
  onGameOver,
  running: ownRunning,
  defaultRunning = false,
  onRunningChange,
  color = 'accent',
  label = 'Snake',
  info,
  labels,
  className,
  ...rest
}: SnakeGameProps) {
  const words = { ...WORDS, ...labels }
  const [heldSpeed, setSpeed] = useState(defaultSpeed)
  const asked = ownSpeed ?? heldSpeed
  const speed = SPEEDS.includes(asked) ? asked : 'medium'
  const [heldWalls, setWalls] = useState(defaultWalls)
  const walls = ownWalls ?? heldWalls
  const [heldRunning, setRunning] = useState(defaultRunning)
  const running = ownRunning ?? heldRunning
  const across = sizeOf(columns)
  const down = sizeOf(rows)

  const game = useRef<Game | null>(null)
  const [, setTurn] = useState(0)
  const [end, setEnd] = useState<'died' | 'won' | null>(null)
  const [record, setRecord] = useState(false)
  /** The best of each way to play, for as long as the page is open. */
  const [bests, setBests] = useState<Partial<Record<string, number>>>({})
  game.current ??= newGame(across, down, walls)
  // The slowest speed counts, so that a score cannot be made slowly and kept as a faster best.
  const pace = slower(game.current.pace, speed)
  const mode = `${walls ? 'walls' : 'open'}-${pace}`
  const key = storageKey ? `${storageKey}:${mode}` : undefined
  const saved = scoreFrom(useSaved(key))
  const best = Math.max(saved, bests[mode] ?? 0)

  const restart = () => {
    game.current = newGame(across, down, walls)
    setEnd(null)
    setRecord(false)
    setTurn((turn) => turn + 1)
  }

  // Another board is another game, and so are walls. The one on it ends, and the new one waits.
  useEffect(() => {
    const now = game.current
    if (!now) return
    const { columns, rows, walls: had } = now.snake
    if (columns === across && rows === down && had === walls) return
    if (now.moved && end === null) onGameOver?.(now.score)
    restart()
    if (!running) return
    setRunning(false)
    onRunningChange?.(false)
  })

  const draw = (board: GameScreen) => {
    const now = game.current
    if (!now) return
    const { body, food } = now.snake
    board.clear()
    if (food) {
      // It breathes while the game goes on.
      const size = now.steps % 8 < 4 ? 0.62 : 0.84
      board.dot(food.column, food.row, { color: 'good', size })
    }
    const paint = end === 'died' ? 'hot' : color
    for (let i = body.length - 1; i >= 0; i--) {
      const part = body[i]
      if (!part) continue
      const thin = 0.94 - 0.32 * (i / Math.max(1, body.length - 1))
      const size = i === 0 ? 1.07 : now.bites.includes(i) ? 1.12 : thin
      board.dot(part.column, part.row, { color: paint, size })
    }
  }

  const describe = () => {
    const snake = game.current?.snake
    const [head] = snake?.body ?? []
    if (!snake || !head) return ''
    return words.describe({
      length: snake.body.length,
      way: snake.way,
      column: head.column + 1,
      row: head.row + 1,
      food: snake.food
        ? { across: snake.food.column - head.column, down: snake.food.row - head.row }
        : null,
      clear: clearAhead(snake),
    })
  }

  const fresh = !game.current.moved
  const chosen: ReactNode = settings ? (
    <div className="dw-snake-settings">
      <SegmentedControl<SnakeSpeed>
        className="dw-snake-speed"
        label={words.speed}
        value={speed}
        options={SPEEDS.map((value) => ({ value, label: words[value] }))}
        onValueChange={(next) => {
          setSpeed(next)
          onSpeedChange?.(next)
        }}
      />
      <Switch
        checked={walls}
        onCheckedChange={(next) => {
          setWalls(next)
          onWallsChange?.(next)
        }}
      >
        {words.walls}
      </Switch>
    </div>
  ) : null

  return (
    <GameBoard
      {...rest}
      className={className ? `dw-snake ${className}` : 'dw-snake'}
      columns={across}
      rows={down}
      rate={RATES[speed]}
      open={!walls}
      color={color}
      label={label}
      running={running}
      onRunningChange={(next) => {
        setRunning(next)
        onRunningChange?.(next)
      }}
      over={end !== null}
      won={end === 'won'}
      score={game.current.score}
      best={best > 0 ? best : undefined}
      info={record && end ? words.newBest : info}
      describe={describe}
      actions={chosen}
      // A board that nobody has played yet is not a paused one.
      labels={{
        ...words,
        resume: fresh ? words.start : words.resume,
        paused: fresh ? '' : words.paused,
      }}
      onDraw={draw}
      onRestart={restart}
      onStep={(board, { keys }) => {
        const now = game.current
        if (!now) return false
        for (const pressed of keys.pressed) turn(now.snake, pressed)
        const result = move(now.snake, Math.random)
        if (result === 'wait') return true
        const first = !now.moved
        now.moved = true
        // At the first step, and when it slows down, there is another best to beat.
        if (now.pace !== pace) {
          now.pace = pace
          now.toBeat = best
          setRecord(false)
        }
        if (result === 'died') {
          const [head] = now.snake.body
          if (head) board.ripple(head.column, head.row)
          setEnd('died')
          onGameOver?.(now.score)
          return false
        }
        now.steps++
        now.bites = now.bites.map((at) => at + 1).filter((at) => at < now.snake.body.length)
        if (result === 'ate' || result === 'won') {
          now.score++
          now.bites.push(0)
          const [head] = now.snake.body
          if (head) board.ripple(head.column, head.row)
          if (now.toBeat > 0 && now.score > now.toBeat) setRecord(true)
          if (now.score > best) {
            setBests((old) => ({ ...old, [mode]: now.score }))
            if (key) save(key, String(now.score))
          }
          setTurn((turn) => turn + 1)
        } else if (first) setTurn((turn) => turn + 1)
        draw(board)
        if (result !== 'won') return true
        setEnd('won')
        onGameOver?.(now.score)
        return false
      }}
    />
  )
}
