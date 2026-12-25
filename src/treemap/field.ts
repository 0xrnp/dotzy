import { DotBoard } from '../dot-board'
import type { Motion, Tone } from '../engine/wire'
import type { Tile } from './parts'

/** CSS pixels from one dot to the next, as in every area that is filled with dots. */
export const GAP = 4
/** Seconds that a change takes to cross the whole picture. */
const CROSSING = 0.28
const CHANGE = { seconds: 0.35, ease: 'settle' } as const
const TOUCH = { seconds: 0.15, ease: 'settle' } as const
const REST = { size: 0.62, strength: 0.62 }
const TINY = { size: 0.36, strength: 0.55 }
const LIT = { size: 0.8, strength: 1 }

/** Patterns that can be told apart without their colours, close to those of the bars. */
const LOOKS: readonly ((x: number, y: number, right: number, bottom: number) => boolean)[] = [
  () => true,
  // An outline, and dots far apart inside, because an empty area would say that there is nothing.
  (x, y, right, bottom) =>
    x === 0 || y === 0 || x === right || y === bottom || (x % 4 === 2 && y % 4 === 2),
  (x, y) => (x + y) % 3 === 0,
  (x, y) => (x + y) % 2 === 0,
  (_, y) => y % 2 === 0,
]

export interface FieldFrame {
  tiles: readonly Tile[]
  /** Which tile is at every dot. */
  map: Int32Array
  columns: number
  rows: number
  colors: readonly Tone[]
  /** Dots that a name stands on, which stay dark. */
  names: readonly { left: number; top: number; right: number; bottom: number }[]
}

/** Draws the tiles as areas of dots. */
export class Field {
  readonly #board: DotBoard
  #frame: FieldFrame | null = null
  #lit = -1

  constructor(canvas: HTMLCanvasElement, columns: number, rows: number, motion: Motion) {
    this.#board = new DotBoard(canvas, { columns, rows, gap: GAP, motion })
  }

  adapt(motion: Motion, revision: string): void {
    this.#board.update({ motion })
    this.#board.refresh(revision)
  }

  destroy(): void {
    this.#board.destroy()
  }

  /** The dots change like a wave that starts at `from`, a place in dots. */
  show(frame: FieldFrame, from: readonly [number, number] | null): void {
    const first = this.#frame === null
    const { columns, rows } = frame
    const resized = columns !== this.#board.columns || rows !== this.#board.rows
    this.#frame = frame
    this.#lit = -1
    if (resized) this.#board.update({ columns, rows })
    const { size, strength, tone, delay } = this.#board.next
    size.fill(0)
    strength.fill(0)
    const far = Math.hypot(columns, rows)
    const [fromX, fromY] = from ?? [columns / 2, rows / 2]
    const tones = frame.colors.map((color) => this.#board.tone(color))
    for (let row = 0, dot = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++, dot++) {
        delay[dot] = (Math.hypot(column - fromX, row - fromY) / far) * CROSSING
        const at = frame.map[dot] ?? -1
        const tile = frame.tiles[at]
        if (!tile || tile.open) continue
        const { left, top, right, bottom } = tile.cells
        const has = LOOKS[tile.look % LOOKS.length]
        if (!has?.(column - left, row - top, right - left - 1, bottom - top - 1)) continue
        const rest = tile.tiny ? TINY : REST
        size[dot] = rest.size
        strength[dot] = rest.strength
        tone[dot] = tones[at] ?? tone[dot] ?? 0
      }
    }
    for (const { left, top, right, bottom } of frame.names) {
      for (let row = top; row < bottom; row++)
        size.fill(0, row * columns + left, row * columns + Math.min(columns, right))
    }
    this.#board.go(first || resized ? undefined : CHANGE)
  }

  /** Lights one tile, and all that is in it. -1 for none. */
  light(lit: number): void {
    const frame = this.#frame
    if (!frame || lit === this.#lit) return
    const { size, strength, delay } = this.#board.next
    this.#lit = lit
    delay.fill(0)
    for (let dot = 0; dot < size.length; dot++) {
      if (size[dot] === 0) continue
      const at = frame.map[dot] ?? -1
      const on = lit >= 0 && (at === lit || frame.tiles[at]?.parent === lit)
      const look = on ? LIT : frame.tiles[at]?.tiny ? TINY : REST
      size[dot] = look.size
      strength[dot] = look.strength
    }
    this.#board.go(TOUCH)
  }
}
