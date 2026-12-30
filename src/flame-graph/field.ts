import { DotBoard } from '../dot-board'
import type { Motion, Tone } from '../engine/wire'

/** CSS pixels from one dot to the next, as in every area that is filled with dots. */
export const GAP = 4
/** Rows of dots for a level: five beside the name, the line under it, and a dark one. */
export const LEVEL = 7
const LINE = LEVEL - 2
/** Seconds that a change takes to cross the whole picture. */
const CROSSING = 0.28
const CHANGE = { seconds: 0.35, ease: 'settle' } as const
const TOUCH = { seconds: 0.15, ease: 'settle' } as const

export interface FlameArea {
  /** Counted from the first level that is drawn. */
  level: number
  left: number
  right: number
  joined: boolean
  found: boolean
  /** Columns at its beginning that the name stands on, which stay dark. */
  name: number
}

export interface FlameScene {
  areas: readonly FlameArea[]
  columns: number
  levels: number
  /** The first level that is drawn. */
  first: number
  color: Tone
}

/** Draws the frames as areas of dots, with a line of dots under each. */
export class Field {
  readonly #board: DotBoard
  #scene: FlameScene | null = null
  #lit = -1

  constructor(canvas: HTMLCanvasElement, columns: number, levels: number, motion: Motion) {
    this.#board = new DotBoard(canvas, { columns, rows: levels * LEVEL, gap: GAP, motion })
  }

  adapt(motion: Motion, revision: string): void {
    this.#board.update({ motion })
    this.#board.refresh(revision)
  }

  destroy(): void {
    this.#board.destroy()
  }

  /** The dots change like a wave that starts at `from`, a place in dots. */
  show(scene: FlameScene, from: readonly [number, number] | null): void {
    const before = this.#scene
    const { columns, first } = scene
    const rows = scene.levels * LEVEL
    const resized = columns !== this.#board.columns || rows !== this.#board.rows
    if (resized) this.#board.update({ columns, rows })
    this.#scene = scene
    this.#lit = -1
    const { size, strength, delay } = this.#board.next
    size.fill(0)
    strength.fill(0)
    const far = Math.hypot(columns, rows)
    const [fromX, fromY] = from ?? [columns / 2, 0]
    for (let row = 0, dot = 0; row < rows; row++)
      for (let column = 0; column < columns; column++, dot++)
        delay[dot] = (Math.hypot(column - fromX, row - fromY) / far) * CROSSING
    for (const area of scene.areas) this.#paint(area, false)
    // What was only scrolled is the same picture in another place.
    const jumps = resized || before === null || before.first !== first
    this.#board.go(jumps ? undefined : CHANGE)
  }

  /** Lights one area, by its place in the scene. -1 for none. */
  light(lit: number): void {
    if (!this.#scene || lit === this.#lit) return
    const before = this.#scene.areas[this.#lit]
    const now = this.#scene.areas[lit]
    this.#lit = lit
    this.#board.next.delay.fill(0)
    if (before) this.#paint(before, false)
    if (now) this.#paint(now, true)
    this.#board.go(TOUCH)
  }

  /** Found frames are full of large dots and the others half full, so it can be seen without colour. */
  #paint({ level, left, right, joined, found, name }: FlameArea, lit: boolean): void {
    const scene = this.#scene
    if (!scene) return
    const { size, strength, tone } = this.#board.next
    const color = this.#board.tone(found ? scene.color : 'ink')
    const top = level * LEVEL
    const end = Math.max(left + 1, right - 1)
    for (let y = 0; y <= LINE; y++) {
      for (let x = left; x < end; x++) {
        const line = y === LINE || x === left
        const dark = !line && (x <= left + name || (!found && (x + y) % 2 === 1))
        const dot = (top + y) * scene.columns + x
        const small = joined && !found
        size[dot] = dark ? 0 : small ? 0.4 : found ? (joined ? 0.6 : 0.8) : line ? 0.66 : 0.5
        strength[dot] = lit || found ? 1 : line ? 0.7 : 0.42
        tone[dot] = color
      }
    }
  }
}
