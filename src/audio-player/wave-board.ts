import { DotBoard, type Move } from '../dot-board'
import type { Motion, Tone } from '../engine/wire'
import { resample } from './peaks'

export interface WaveLook {
  peaks: readonly number[]
  /** Share that was played, from 0 to 1. */
  share: number
  state: 'idle' | 'busy' | 'done' | 'failed'
  color: Tone | undefined
}

export const GAP = 4
const ROWS = 12
/** Where it is silent, two rows are left: the wire of every other part. */
const MIDDLE = (ROWS - 1) / 2
const REACH = MIDDLE - 0.5
const CHANGE: Move = { seconds: 0.25, ease: 'settle' }
/** Seconds for one column of the way that a wave of work goes, and columns between two of them. */
const BEAT = 0.05
const WAVE = 14

/** A sound as columns of dots, lit as far as it was played. */
export class WaveBoard {
  readonly #board: DotBoard
  #look: WaveLook
  #columns: number[]
  #since = 0
  #phase = 0

  constructor(canvas: HTMLCanvasElement, columns: number, motion: Motion, look: WaveLook) {
    this.#look = look
    this.#columns = resample(look.peaks, columns)
    this.#board = new DotBoard(canvas, {
      columns,
      rows: ROWS,
      gap: GAP,
      motion,
      onStep: (dt, now) => this.#step(dt, now),
    })
    this.#write()
    this.#board.go()
  }

  show(look: WaveLook): void {
    if (look.peaks !== this.#look.peaks) this.#columns = resample(look.peaks, this.#board.columns)
    if (look.state !== this.#look.state) this.#phase = 0
    this.#look = look
    this.#write()
    this.#board.go(CHANGE)
    this.#board.wake()
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  resize(columns: number): void {
    if (columns === this.#board.columns) return
    this.#board.update({ columns })
    this.#columns = resample(this.#look.peaks, columns)
    this.#write()
    this.#board.go()
  }

  destroy(): void {
    this.#board.destroy()
  }

  #step(dt: number, motion: Motion): boolean {
    if (this.#look.state !== 'busy' || motion === 'off') return false
    this.#since += dt
    if (this.#since < BEAT) return true
    this.#since = 0
    this.#phase += 1
    this.#write()
    this.#board.go(CHANGE)
    return true
  }

  #write(): void {
    const { columns, next } = this.#board
    const { share, state, color } = this.#look
    const tone = this.#board.tone(
      state === 'failed' ? 'hot' : (color ?? (state === 'idle' ? 'accent' : state)),
    )
    const rest = this.#board.tone('ink')
    const middle = (columns - 1) / 2
    for (let column = 0; column < columns; column++) {
      // As a broken wire: a gap in the middle.
      const gone = state === 'failed' && Math.abs(column - middle) < 2
      const lit =
        state === 'done' ||
        (state === 'busy'
          ? (columns * WAVE + this.#phase - column) % WAVE < 4
          : state === 'failed'
            ? column < middle
            : (column + 0.5) / columns <= share)
      const reach = 0.5 + (this.#columns[column] ?? 0) * REACH
      for (let row = 0; row < ROWS; row++) {
        const dot = row * columns + column
        const on = !gone && Math.abs(row - MIDDLE) <= reach
        next.size[dot] = on ? (lit ? 0.62 : 0.46) : 0
        next.strength[dot] = on ? (lit ? 1 : 0.5) : 0
        next.tone[dot] = lit ? tone : rest
        next.delay[dot] = 0
      }
    }
  }
}
