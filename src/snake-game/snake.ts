import type { GameCell, GameKey } from '../game-board'

type Way = Exclude<GameKey, 'action'>

const BY: Record<Way, readonly [column: number, row: number]> = {
  up: [0, -1],
  down: [0, 1],
  left: [-1, 0],
  right: [1, 0],
}
const BACK: Record<Way, Way> = { up: 'down', down: 'up', left: 'right', right: 'left' }
/** Turns that are remembered, so that two quick ones round a corner are both taken. */
const TURNS = 3

export interface Ground {
  columns: number
  rows: number
  /** The edge kills. Without walls the snake comes back on the other side. */
  walls: boolean
}

export interface Snake extends Ground {
  /** The head first. */
  body: GameCell[]
  way: Way
  turns: Way[]
  /** Null when there is no room left for any. */
  food: GameCell | null
  /** It has been one step before the end, and was given another to turn away. */
  warned: boolean
}

export function newSnake(ground: Ground): Snake {
  const { columns, rows } = ground
  const row = Math.floor(rows / 2)
  const head = Math.max(2, Math.floor(columns / 3))
  return {
    ...ground,
    body: [0, 1, 2].map((back) => ({ column: head - back, row })),
    way: 'right',
    turns: [],
    // Straight ahead, so that the first one is easy.
    food: { column: Math.min(columns - 1, head + Math.max(2, Math.floor(columns / 3))), row },
    warned: false,
  }
}

/** Takes a turn for one of the next steps. Back into itself is not a turn. */
export function turn(snake: Snake, key: GameKey): void {
  if (key === 'action' || snake.turns.length >= TURNS) return
  const from = snake.turns.at(-1) ?? snake.way
  if (key !== from && key !== BACK[from]) snake.turns.push(key)
}

/** The place one step from another, or null beyond a wall. */
function beside({ columns, rows, walls }: Ground, from: GameCell, way: Way): GameCell | null {
  const [across, down] = BY[way]
  const column = from.column + across
  const row = from.row + down
  if (column >= 0 && row >= 0 && column < columns && row < rows) return { column, row }
  return walls ? null : { column: (column + columns) % columns, row: (row + rows) % rows }
}

const same = (a: GameCell, b: GameCell) => a.column === b.column && a.row === b.row

/** A free place, each as likely as any other. `random` is from 0 up to 1. */
function freePlace({ columns, rows, body }: Snake, random: () => number): GameCell | null {
  const taken = new Set(body.map(({ column, row }) => row * columns + column))
  const free = columns * rows - taken.size
  if (free <= 0) return null
  let left = Math.min(free - 1, Math.floor(random() * free))
  for (let at = 0; at < columns * rows; at++) {
    if (taken.has(at) || left-- > 0) continue
    return { column: at % columns, row: Math.floor(at / columns) }
  }
  return null
}

/** `wait` is the one step of warning, in which nothing moves. */
export type Moved = 'moved' | 'ate' | 'wait' | 'died' | 'won'

/** One step. The snake is changed. */
export function move(snake: Snake, random: () => number): Moved {
  const way = snake.turns.shift() ?? snake.way
  const [head] = snake.body
  if (!head) return 'died'
  const to = beside(snake, head, way)
  const eats = to !== null && snake.food !== null && same(to, snake.food)
  // The end of the tail has left its place by the time the head gets there, unless it grows.
  const solid = eats ? snake.body : snake.body.slice(0, -1)
  if (!to || solid.some((part) => same(part, to))) {
    if (snake.warned) return 'died'
    snake.warned = true
    // They were meant to follow the turn that was not made, and could lead back into the body.
    snake.turns = []
    return 'wait'
  }
  snake.way = way
  snake.warned = false
  snake.body.unshift(to)
  if (!eats) {
    snake.body.pop()
    return 'moved'
  }
  snake.food = freePlace(snake, random)
  return snake.food ? 'ate' : 'won'
}

/** The steps straight on until something is in the way, or null when nothing ever is. */
export function clearAhead(snake: Snake): number | null {
  const { body, columns, rows, walls, way } = snake
  const [head] = body
  if (!head) return 0
  const places = new Map(body.map(({ column, row }, i) => [row * columns + column, i]))
  // Once round, and without walls it is where it was.
  const round = way === 'left' || way === 'right' ? columns : rows
  let at = head
  for (let steps = 1; steps <= round; steps++) {
    const next = beside(snake, at, way)
    if (!next) return steps - 1
    // A part of the body has left by then when the tail gets there first.
    const part = places.get(next.row * columns + next.column)
    if (part !== undefined && steps < body.length - part) return steps - 1
    at = next
  }
  return walls ? round : null
}
