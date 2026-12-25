import { DotBoard } from '../dot-board'
import { largest, smallest } from '../engine/geometry'
import type { Motion, Tone } from '../engine/wire'

/** A dot of the board, from the top left, both from 0. */
export interface GameCell {
  column: number
  row: number
}

export interface DotOptions {
  /** One of the theme, such as `good`, or any CSS colour. That of the board when left out. */
  color?: Tone | undefined
  /** 0 is nothing, and 1 touches the neighbours. */
  size?: number | undefined
  /** How bright it is, from 0 to 1. */
  strength?: number | undefined
}

/** What a game draws on. Every dot keeps what it was given until it is given something else. */
export interface GameScreen {
  readonly columns: number
  readonly rows: number
  /** Every dot back to the quiet grid. */
  clear(): void
  /** Lights a dot. Beside the board nothing happens. */
  dot(column: number, row: number, options?: DotOptions): void
  /** A ring that runs out from a dot, for something that happened there. */
  ripple(column: number, row: number): void
}

const QUIET = { size: 0.24, strength: 0.24 }
const LIT = 0.84
/** Dots around the start of a ripple that answer to it, and seconds from one to the next. */
const REACH = 6
const SPREAD = 0.035
const MOST_RIPPLES = 4

const within = (n: number | undefined, most: number, or: number) =>
  typeof n === 'number' && Number.isFinite(n) ? Math.min(most, Math.max(0, n)) : or

/** A count of columns or rows that the page asked for, as one that can be drawn. */
export const countOf = (n: number, or: number): number =>
  Number.isFinite(n) && n >= 1 ? Math.min(120, Math.floor(n)) : or

export class GameStage implements GameScreen {
  readonly #board: DotBoard
  #color: Tone = 'accent'
  #ripples: GameCell[] = []

  constructor(
    canvas: HTMLCanvasElement,
    options: { columns: number; rows: number; gap: number; motion: Motion },
    /** Runs on every frame while it returns true. */
    tick: (dt: number) => boolean,
  ) {
    this.#board = new DotBoard(canvas, { ...options, onStep: tick })
    this.clear()
  }

  get columns(): number {
    return this.#board.columns
  }

  get rows(): number {
    return this.#board.rows
  }

  update(options: { columns: number; rows: number; gap: number; motion: Motion }): void {
    const { columns, rows } = this.#board
    this.#board.update(options)
    if (options.columns !== columns || options.rows !== rows) this.clear()
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  setColor(color: Tone): void {
    this.#color = color
  }

  clear(): void {
    const { size, strength, tone, delay } = this.#board.next
    size.fill(QUIET.size)
    strength.fill(QUIET.strength)
    tone.fill(this.#board.tone('ink'))
    delay.fill(0)
  }

  dot(column: number, row: number, { color, size, strength }: DotOptions = {}): void {
    const at = this.#at(column, row)
    if (at < 0) return
    const next = this.#board.next
    next.size[at] = within(size, Math.SQRT2, LIT)
    next.strength[at] = within(strength, 1, 1)
    next.tone[at] = this.#board.tone(typeof color === 'string' && color ? color : this.#color)
  }

  ripple(column: number, row: number): void {
    if (this.#at(column, row) < 0) return
    this.#ripples = [...this.#ripples.slice(1 - MOST_RIPPLES), { column, row }]
  }

  /** Sends the dots on their way to what was drawn since the last time. */
  show(seconds: number): void {
    const board = this.#board
    const { delay } = board.next
    board.go({ seconds, ease: 'settle' })
    for (const from of this.#ripples) {
      delay.fill(Number.POSITIVE_INFINITY)
      const last = smallest([board.rows - 1, Math.round(from.row) + REACH])
      for (let row = largest([0, Math.round(from.row) - REACH]); row <= last; row++) {
        for (let column = 0; column < board.columns; column++) {
          const far = Math.hypot(column - from.column, row - from.row)
          if (far <= REACH) delay[row * board.columns + column] = far * SPREAD
        }
      }
      board.go({ seconds: 0.32, ease: 'settle', swell: 0.3 })
      delay.fill(0)
    }
    this.#ripples = []
  }

  cellAt(clientX: number, clientY: number): GameCell | null {
    const dot = this.#board.dotAt(clientX, clientY)
    if (dot < 0) return null
    const column = dot % this.#board.columns
    return { column, row: (dot - column) / this.#board.columns }
  }

  wake(): void {
    this.#board.wake()
  }

  destroy(): void {
    this.#board.destroy()
  }

  #at(column: number, row: number): number {
    const x = Math.round(column)
    const y = Math.round(row)
    const inside = x >= 0 && y >= 0 && x < this.#board.columns && y < this.#board.rows
    return inside ? y * this.#board.columns + x : -1
  }
}

/** The dots on the way from one to another, without the first, so that a fast drag leaves no hole. */
export function cellsTo(from: GameCell, to: GameCell): GameCell[] {
  const [across, down] = [to.column - from.column, to.row - from.row]
  const steps = largest([Math.abs(across), Math.abs(down)])
  return Array.from({ length: steps }, (_, i) => ({
    column: from.column + Math.round((across * (i + 1)) / steps),
    row: from.row + Math.round((down * (i + 1)) / steps),
  }))
}
