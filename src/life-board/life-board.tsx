import { type ReactNode, useMemo, useRef, useState } from 'react'
import { Accordion } from '../accordion'
import { Button } from '../button'
import {
  GameBoard,
  type GameBoardLabels,
  type GameBoardProps,
  type GameCell,
  type GameKey,
  type GameScreen,
} from '../game-board'
import { countOf } from '../game-board/stage'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Select } from '../select'
import { SegmentedControl } from '../toggle'
import { fits, type LifePattern, lifePatterns, nextGeneration, place } from './life'
import { LifeRules, ruleFrames } from './life-rules'
import './life-board.css'

export type LifeSpeed = 'slow' | 'medium' | 'fast'

export interface LifeBoardLabels extends GameBoardLabels {
  generation: string
  alive: string
  /** Shown while no cell is alive. */
  draw: string
  step: string
  clear: string
  pattern: string
  choose: string
  speed: string
  slow: string
  medium: string
  fast: string
  how: string
  /** Names the controls of the explanation. */
  rules: string
  /** The words of the explanation, one for each of its pictures. The last one stays to the end. */
  captions: readonly string[]
  /** Where the square is, for screen readers. */
  cell: (column: number, row: number, alive: boolean) => string
}

export interface LifeBoardProps
  extends Omit<
    GameBoardProps,
    | 'actions'
    | 'actionLabel'
    | 'best'
    | 'cursor'
    | 'describe'
    | 'info'
    | 'labels'
    | 'onDraw'
    | 'onPointer'
    | 'onPress'
    | 'onRestart'
    | 'onStep'
    | 'open'
    | 'over'
    | 'pad'
    | 'pauseOnLeave'
    | 'rate'
    | 'score'
    | 'won'
  > {
  /** Cells from left to right, from 5 to 120. */
  columns?: number | undefined
  /** Cells from top to bottom, from 5 to 120. */
  rows?: number | undefined
  /** What there is to choose from. One that does not fit on the board is not offered. */
  patterns?: readonly LifePattern[] | undefined
  /** The name of the pattern that is on the board at first. An empty board for an unknown name. */
  defaultPattern?: string | undefined
  /** How fast the generations follow. Give it to keep the speed yourself. */
  speed?: LifeSpeed | undefined
  /** Where `speed` starts, when the component keeps it. */
  defaultSpeed?: LifeSpeed | undefined
  /** Called with the new `speed`. */
  onSpeedChange?: ((speed: LifeSpeed) => void) | undefined
  /** Each edge is a neighbour of the one across. Without it nothing lives beyond the edge. */
  wrap?: boolean | undefined
  /** Adds the rules, explained in pictures, under the board. */
  explain?: boolean | undefined
  /** Level of the heading of the explanation, to fit the page around it. */
  headingLevel?: 2 | 3 | 4 | 5 | 6 | undefined
  labels?: Partial<LifeBoardLabels> | undefined
}

const RATES: Record<LifeSpeed, number> = { slow: 3, medium: 8, fast: 18 }
const SPEEDS = ['slow', 'medium', 'fast'] as const

const WORDS = {
  start: 'Play',
  resume: 'Play',
  keys: 'Arrow keys move the square, the space bar draws, Enter plays and pauses.',
  touch: 'Tap or drag on the board to draw.',
  generation: 'Generation',
  alive: 'alive',
  draw: 'Draw on the board to begin.',
  step: 'Step',
  clear: 'Clear',
  pattern: 'Pattern',
  choose: 'Your own',
  speed: 'Speed',
  slow: 'Slow',
  medium: 'Medium',
  fast: 'Fast',
  how: 'How it works',
  rules: 'Rules of life',
  captions: [
    'Every dot is a cell, alive or not. Each one looks at the eight places around it.',
    'This one has 1 live neighbour. With fewer than 2 it is too lonely.',
    'So it is gone. Its neighbour had only this one, and is gone too.',
    'With 2 or 3 live neighbours a cell lives on. The middle one has 2.',
    'It stayed. The ends died, and two empty places with exactly 3 neighbours came alive.',
    'With 4 or more a cell is too crowded. The middle one has 4.',
    'It died. Around it, the empty places with exactly 3 neighbours came alive.',
    'Those are all the rules, and every cell follows them at once. These five are a glider.',
    'Each step some die and others are born.',
    'The shape that comes of it is not the one before.',
    'It tumbles on, a little further along.',
    'Four steps later it is the same glider, one place down and across. It walks.',
  ],
  cell: (column, row, alive) => `Column ${column}, row ${row}, ${alive ? 'alive' : 'empty'}.`,
} satisfies Partial<LifeBoardLabels>

const MOVES: Record<Exclude<GameKey, 'action'>, readonly [column: number, row: number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}
const NONE: readonly LifePattern[] = []
const sizeOf = (n: number, or: number) => Math.max(5, countOf(n, or))

interface World {
  cells: Uint8Array
  /** The generation before, for what was born and what has just died. */
  before: Uint8Array
  generation: number
  alive: number
}

const living = (cells: Uint8Array) => {
  let alive = 0
  for (const cell of cells) alive += cell
  return alive
}
const worldOf = (cells: Uint8Array): World => ({
  cells,
  before: cells,
  generation: 0,
  alive: living(cells),
})

/** Moves one generation on. False when nothing changed, so there is nothing to wait for. */
function advance(world: World, columns: number, rows: number, wrap: boolean): boolean {
  const next = nextGeneration(world.cells, columns, rows, wrap)
  const changed = next.some((cell, at) => cell !== world.cells[at])
  world.before = world.cells
  world.cells = next
  world.alive = living(next)
  if (changed) world.generation++
  return changed
}

/** Conway's game of life: play it, step through it, and draw into it. */
export function LifeBoard({
  columns = 32,
  rows = 22,
  size = 18,
  patterns = lifePatterns,
  defaultPattern = 'R-pentomino',
  speed: ownSpeed,
  defaultSpeed = 'medium',
  onSpeedChange,
  wrap = true,
  explain = true,
  headingLevel = 3,
  running: ownRunning,
  defaultRunning = false,
  onRunningChange,
  color = 'accent',
  label = 'Game of life',
  labels,
  className,
  ...rest
}: LifeBoardProps) {
  const words = { ...WORDS, ...labels }
  const across = sizeOf(columns, 32)
  const down = sizeOf(rows, 22)
  const [heldSpeed, setSpeed] = useState(defaultSpeed)
  const asked = ownSpeed ?? heldSpeed
  const speed = SPEEDS.includes(asked) ? asked : 'medium'
  const [heldRunning, setHeldRunning] = useState(defaultRunning)
  const running = ownRunning ?? heldRunning
  const setRunning = (next: boolean) => {
    setHeldRunning(next)
    onRunningChange?.(next)
  }
  // The first of each name, as the name is all that tells them apart.
  const names = new Set<string>()
  const offered = (Array.isArray(patterns) ? patterns : NONE).filter((one) => {
    const name = one?.name
    if (typeof name !== 'string' || !name || names.has(name) || !fits(one, across, down))
      return false
    names.add(name)
    return true
  })
  const [chosen, setChosen] = useState<string | null>(defaultPattern)
  const [cursor, setCursor] = useState<GameCell>({
    column: Math.floor(across / 2),
    row: Math.floor(down / 2),
  })
  const [said, setSaid] = useState('')
  const [, setTurn] = useState(0)
  const redraw = () => setTurn((turn) => turn + 1)
  const live = useLive()
  const locale = useLocale()
  const number = new Intl.NumberFormat(locale)

  // Another size of board starts from the pattern again.
  const made = useRef<{ world: World; across: number; down: number } | null>(null)
  if (!made.current || made.current.across !== across || made.current.down !== down) {
    const first = offered.find((one) => one.name === chosen)
    made.current = { world: worldOf(place(first, across, down)), across, down }
  }
  const world = () => made.current?.world ?? worldOf(new Uint8Array(across * down))

  /** The value that a drag paints, and the dot that a press touched. */
  const paint = useRef(1)
  const drawing = useRef(false)
  const touched = useRef<GameCell | null>(null)

  const inside = ({ column, row }: GameCell) => ({
    column: Math.min(across - 1, column),
    row: Math.min(down - 1, row),
  })
  const at = ({ column, row }: GameCell) => row * across + column

  const set = (cell: GameCell, value: number) => {
    const now = world()
    if (now.cells[at(cell)] === value) return
    // Copies, because what was born is read from the difference between the two.
    now.cells = now.cells.slice()
    now.before = now.before.slice()
    now.cells[at(cell)] = value
    now.before[at(cell)] = value
    now.alive += value ? 1 : -1
    setChosen(null)
    redraw()
  }

  const draw = (board: GameScreen) => {
    const { cells, before } = world()
    board.clear()
    for (let i = 0; i < cells.length; i++) {
      const column = i % across
      const row = (i - column) / across
      // Born a little larger, and what has just died leaves a small mark.
      if (cells[i]) board.dot(column, row, { size: before[i] ? 0.86 : 1 })
      else if (before[i]) board.dot(column, row, { size: 0.44, strength: 0.45 })
    }
    if (touched.current) board.ripple(touched.current.column, touched.current.row)
    touched.current = null
  }

  const onPress = (key: GameKey) => {
    const from = inside(cursor)
    let to = from
    if (key === 'action') {
      const value = world().cells[at(from)] ? 0 : 1
      touched.current = from
      set(from, value)
      setSaid(words.cell(from.column + 1, from.row + 1, value === 1))
    } else {
      const [x, y] = MOVES[key]
      to = { column: (from.column + x + across) % across, row: (from.row + y + down) % down }
      setCursor(to)
      setSaid(words.cell(to.column + 1, to.row + 1, world().cells[at(to)] === 1))
    }
    return true
  }

  const step = () => {
    if (running) setRunning(false)
    advance(world(), across, down, wrap)
    redraw()
  }

  const start = (cells: Uint8Array) => {
    if (made.current) made.current.world = worldOf(cells)
    redraw()
  }

  const { generation, alive } = world()
  const info: ReactNode = (
    <>
      {words.generation} <b>{number.format(generation)}</b>, <b>{number.format(alive)}</b>{' '}
      {words.alive}
    </>
  )

  const frames = useMemo(() => ruleFrames(labels?.captions ?? WORDS.captions), [labels?.captions])

  const actions = (
    <>
      <Button variant="quiet" className="dw-life-action" onClick={step}>
        {words.step}
      </Button>
      <Button
        variant="quiet"
        className="dw-life-action"
        onClick={() => {
          if (running) setRunning(false)
          setChosen(null)
          start(new Uint8Array(across * down))
        }}
      >
        {words.clear}
      </Button>
      {alive === 0 ? <p className="dw-life-empty">{words.draw}</p> : null}
      <div className="dw-life-settings">
        <Select
          className="dw-life-pattern"
          label={words.pattern}
          placeholder={words.choose}
          value={offered.some((one) => one.name === chosen) ? chosen : null}
          options={offered.map(({ name }) => ({ value: name, label: name }))}
          onValueChange={(name) => {
            setChosen(name)
            start(
              place(
                offered.find((one) => one.name === name),
                across,
                down,
              ),
            )
          }}
        />
        <SegmentedControl<LifeSpeed>
          className="dw-life-speed"
          label={words.speed}
          value={speed}
          options={SPEEDS.map((value) => ({ value, label: words[value] }))}
          onValueChange={(next) => {
            setSpeed(next)
            onSpeedChange?.(next)
          }}
        />
      </div>
    </>
  )

  return (
    <div className={className ? `dw-life ${className}` : 'dw-life'}>
      <GameBoard
        {...rest}
        columns={across}
        rows={down}
        size={size}
        rate={RATES[speed]}
        open={wrap}
        color={color}
        label={label}
        running={running}
        onRunningChange={setRunning}
        pauseOnLeave={false}
        pad={false}
        cursor={inside(cursor)}
        info={info}
        describe={() =>
          `${words.generation} ${world().generation}, ${world().alive} ${words.alive}.`
        }
        actions={actions}
        labels={words}
        onDraw={draw}
        onPointer={(pointer, first) => {
          const cell = { column: pointer.column, row: pointer.row }
          if (first) {
            paint.current = world().cells[at(cell)] ? 0 : 1
            touched.current = cell
          }
          drawing.current = true
          setCursor(cell)
          set(cell, paint.current)
        }}
        onPress={onPress}
        onStep={(board, { pointer }) => {
          const changed = advance(world(), across, down, wrap)
          draw(board)
          redraw()
          // While someone draws, there may be more any moment.
          return changed || pointer?.down === true
        }}
      />
      {live ? (
        <span role="status" className="dw-hidden">
          {said}
        </span>
      ) : null}
      {explain ? (
        <Accordion
          className="dw-life-how"
          headingLevel={headingLevel}
          hiddenUntilFound={false}
          items={[
            {
              value: 'how',
              title: words.how,
              content: <LifeRules frames={frames} label={words.rules} color={color} />,
            },
          ]}
        />
      ) : null}
    </div>
  )
}
