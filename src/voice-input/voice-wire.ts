import { DotBoard, type Move } from '../dot-board'
import type { Motion, Tone } from '../engine/wire'

export type VoiceState = 'idle' | 'asking' | 'listening' | 'thinking' | 'refused'

export const GAP = 4
const ROWS = 10
/** The wire lies between two rows. */
const MIDDLE = (ROWS - 1) / 2
/** Dots that the voice can bend it up and down. */
const REACH = MIDDLE - 0.5
/** Seconds for one dot of the way from the newest sound to the oldest. */
const BEAT = 0.05
/** Without motion the wire is a gauge, which should not flicker. */
const CALM_BEAT = 0.25
/** Longer than a beat, so that the shape flows and does not step. */
const FLOW: Move = { seconds: 0.12, ease: 'settle' }
const CHANGE: Move = { seconds: 0.35, ease: 'settle', swell: 0.2 }
/** Columns that a wave of work is long. */
const WAVE = 14

/** Between 0 and 1, whatever a page measures. */
export const share = (level: number) => (level > 0 ? Math.min(1, level) : 0)

/** A wire that a voice bends. The newest sound is at its end, and the older ones go to its start. */
export class VoiceWire {
  readonly #board: DotBoard
  readonly #level: () => number
  #state: VoiceState = 'idle'
  #lit = false
  #color: Tone | undefined
  #motion: Motion
  /** How loud it was, from the oldest to the newest. */
  #heard: number[] = []
  /** The loudest since the last beat, so that a short sound is not lost between two. */
  #loudest = 0
  #since = 0
  #phase = 0

  constructor(canvas: HTMLCanvasElement, columns: number, motion: Motion, level: () => number) {
    this.#level = level
    this.#motion = motion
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

  show(state: VoiceState, lit: boolean, color: Tone | undefined): void {
    if (state === this.#state && lit === this.#lit && color === this.#color) return
    if (state !== this.#state) {
      this.#heard = []
      this.#phase = 0
      this.#since = 0
      this.#loudest = 0
    }
    this.#state = state
    this.#lit = lit
    this.#color = color
    this.#write()
    this.#board.go(CHANGE)
    this.#board.wake()
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    this.#write()
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  resize(columns: number): void {
    if (columns === this.#board.columns) return
    this.#board.update({ columns })
    this.#write()
    this.#board.go()
  }

  destroy(): void {
    this.#board.destroy()
  }

  #step(dt: number, motion: Motion): boolean {
    const state = this.#state
    const works = state === 'asking' || state === 'thinking'
    if (state !== 'listening' && !works) return false
    // A wave of work is only a picture. What the voice does is news, also without motion.
    if (works && motion === 'off') return false
    if (state === 'listening') this.#loudest = Math.max(this.#loudest, share(this.#level()))
    this.#since += dt
    if (this.#since < (motion === 'off' ? CALM_BEAT : BEAT)) return true
    // A tab that was away does not catch up.
    this.#since = 0
    if (state === 'listening') {
      this.#heard.push(this.#loudest)
      if (this.#heard.length > this.#board.columns) this.#heard.shift()
      this.#loudest = 0
    } else this.#phase += 1
    this.#write()
    this.#board.go(FLOW)
    return true
  }

  /** How far the wire bends in a column, in shares of its reach. */
  #bend(column: number): number {
    const { columns } = this.#board
    const heard = this.#heard
    switch (this.#state) {
      case 'listening': {
        if (this.#motion === 'off') return 0
        return heard[column - columns + heard.length] ?? 0
      }
      case 'thinking': {
        const away = Math.abs(column - (this.#phase % (columns + WAVE)))
        return away < WAVE / 2 ? 0.45 * Math.cos((away / WAVE) * Math.PI) ** 2 : 0
      }
      default:
        return 0
    }
  }

  #write(): void {
    const { columns, next } = this.#board
    const state = this.#state
    const tone = this.#board.tone(
      state === 'refused' ? 'hot' : state === 'idle' ? 'accent' : (this.#color ?? 'live'),
    )
    const rest = this.#board.tone('ink')
    const last = this.#heard.at(-1) ?? 0
    const middle = (columns - 1) / 2
    for (let column = 0; column < columns; column++) {
      const bend = this.#bend(column)
      const fromBreak = Math.abs(column - middle)
      // As a broken wire of the engine: a gap, and two ends that hang down.
      const gone = state === 'refused' && fromBreak < 2
      const drop = state === 'refused' ? Math.round(3 * Math.exp(-(fromBreak - 2) / 3)) : 0
      const works =
        state === 'asking'
          ? (columns + this.#phase - column) % WAVE < 4
          : state === 'listening' && this.#motion === 'off'
            ? column < last * columns
            : bend > 0.04
      const lit = state === 'refused' || works || (state === 'idle' && this.#lit)
      for (let row = 0; row < ROWS; row++) {
        const dot = row * columns + column
        const away = Math.abs(row - drop - MIDDLE)
        const on = !gone && away <= 0.5 + bend * REACH
        next.size[dot] = on ? (lit ? 0.62 : 0.46) : 0
        // Thinner to the edges, so that a loud voice is a shape and not a block.
        next.strength[dot] = on ? (lit ? 1 - 0.1 * Math.max(0, away - 0.5) : 0.5) : 0
        next.tone[dot] = lit ? tone : rest
        next.delay[dot] = 0
      }
    }
  }
}
