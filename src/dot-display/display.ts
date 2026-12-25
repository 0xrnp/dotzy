import { DotBoard, type Move } from '../dot-board'
import type { Motion, Tone } from '../engine/wire'
import { HEIGHT, type Writing, wrap, write } from './font'

/** Dots of room around the text. */
const EDGE = 1
/** Empty rows between two lines. */
const BETWEEN = 2

/** Closer dots than this cannot be told apart. */
const SMALLEST = 3

const LIT = 0.82
const UNLIT = 0.3
const FAINT = 0.3

/** A new text comes in a wave that every dot answers to. */
const WAVE: Move = { seconds: 0.45, ease: 'settle', swell: 0.28 }
/** Seconds the wave takes to cross the board, or less on a small one. */
const CROSSING = 0.7
const FASTEST = 110
/** A sign or two that change, such as the seconds of a clock. */
const TURN: Move = { seconds: 0.3, ease: 'pop' }

/** Columns a second that a long text runs. */
const PACE = 14
/** Shorter than the time for a column, or upright strokes are never quite lit. */
const RUN: Move = { seconds: 0.035, ease: 'glide' }
/** Seconds it rests with its first letter at the edge, so that one can begin to read. */
const REST = 1.8
/** Empty columns between its end and its next beginning. */
const TAIL = 14

/** What is on the board, in dots. */
export interface Plan {
  columns: number
  rows: number
  lines: readonly string[]
  /** The text is too long, and runs past. */
  runs: boolean
}

/** Columns that a text needs on one line, with the room around it. */
export const widthOf = (text: string): number =>
  Math.max(...text.split('\n').map((line) => write(line).columns)) + 2 * EDGE

const runsPast = (text: string, most: number, mayRun: boolean): boolean =>
  mayRun && !text.includes('\n') && widthOf(text) > most

/** Pixels between dots. Closer together, when that saves a word from being cut in two. */
export function fitSize(text: string, size: number, width: number, mayRun: boolean): number {
  if (runsPast(text, Math.floor(width / size), mayRun)) return size
  const widest = Math.max(...text.split(/\s+/).map(widthOf))
  return Math.min(size, Math.max(SMALLEST, width / widest))
}

/** `most` is the room there is. What does not fit runs past, or gets more lines if it may not. */
export function plan(text: string, most: number, mayRun: boolean): Plan {
  const lines = text.split('\n')
  const fits = widthOf(text) <= most
  const runs = runsPast(text, most, mayRun)
  const shown = fits || runs ? lines : lines.flatMap((line) => wrap(line, most - 2 * EDGE))
  return {
    columns: most,
    rows: shown.length * (HEIGHT + BETWEEN) - BETWEEN + 2 * EDGE,
    lines: shown,
    runs,
  }
}

/** Which dots of the board are lit. */
export function compose({ columns, rows, lines }: Plan): Uint8Array {
  const lit = new Uint8Array(columns * rows)
  lines.forEach((line, i) => {
    const text = write(line)
    const top = EDGE + i * (HEIGHT + BETWEEN)
    for (let y = 0; y < HEIGHT; y++) {
      for (let x = 0; x < Math.min(text.columns, columns - EDGE); x++)
        lit[(top + y) * columns + EDGE + x] = text.lit[y * text.columns + x] ?? 0
    }
  })
  return lit
}

/** So few signs are different that only they should move. */
function isSmallChange(before: string, after: string): boolean {
  if (before.length !== after.length) return false
  const different = [...after].filter((sign, i) => sign !== before[i]).length
  return different * 2 <= after.length
}

/** Most of the text is still there, at its start and its end. */
function isMostlyTheSame(before: string, after: string): boolean {
  const shorter = Math.min(before.length, after.length)
  let start = 0
  while (start < shorter && before[start] === after[start]) start++
  let end = 0
  while (end < shorter - start && before.at(-1 - end) === after.at(-1 - end)) end++
  return (start + end) * 2 >= Math.max(before.length, after.length)
}

/** Shows text on a board of dots. */
export class Display {
  readonly #board: DotBoard
  #text: string | null = null
  #color: number
  readonly #ink: number
  /** The text that runs past, and how far it has. */
  #long: Writing | null = null
  #at = 0
  #rest = REST
  #held = false

  /** The page already showed the same dots, without scripts. */
  readonly #wasThere: boolean

  constructor(
    canvas: HTMLCanvasElement,
    first: Plan,
    { gap, motion, wasThere }: { gap: number; motion: Motion; wasThere: boolean },
  ) {
    const { columns, rows } = first
    this.#wasThere = wasThere
    this.#board = new DotBoard(canvas, {
      columns,
      rows,
      gap,
      motion,
      onStep: (dt, now) => this.#run(dt, now),
    })
    this.#ink = this.#board.tone('ink')
    this.#color = this.#ink
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  show(next: Plan, gap: number, color: Tone): void {
    const board = this.#board
    const { columns, rows, lines, runs } = next
    const text = lines.join('\n')
    const before = this.#text ?? ''
    const first = this.#text === null
    const small = !first && isSmallChange(before, text)
    // Whoever reads a long text does not begin again because a number in it is another.
    const goesOn = runs && this.#long !== null && (small || isMostlyTheSame(before, text))
    const quiet = first && this.#wasThere
    this.#text = text
    this.#color = board.tone(color)
    board.update({ columns, rows, gap })
    this.#long = runs ? write(text) : null
    if (!goesOn) {
      this.#at = 0
      this.#rest = REST
    }
    this.#write(this.#long ? this.#part(this.#long) : compose(next))
    const { delay } = board.next
    const speed = Math.max(FASTEST, columns / CROSSING)
    for (let dot = 0; dot < delay.length; dot++) {
      const row = Math.floor(dot / columns)
      const wave = ((dot % columns) + row * 0.7) / speed
      delay[dot] = quiet ? 0 : small ? row * 0.015 : wave
    }
    if (quiet) {
      board.go()
      board.settle()
    } else if (first) board.whenSeen(() => board.go(WAVE))
    else board.go(small ? TURN : WAVE)
    if (this.#long) board.wake()
  }

  /** Holds a long text where it is, for as long as someone points at it. */
  hold(held: boolean): void {
    this.#held = held
    if (!held) this.#board.wake()
  }

  destroy(): void {
    this.#board.destroy()
  }

  #write(lit: Uint8Array): void {
    const { size, strength, tone } = this.#board.next
    for (let dot = 0; dot < lit.length; dot++) {
      const on = lit[dot] === 1
      size[dot] = on ? LIT : UNLIT
      strength[dot] = on ? 1 : FAINT
      tone[dot] = on ? this.#color : this.#ink
    }
  }

  #run(dt: number, motion: Motion): boolean {
    const long = this.#long
    if (!long || this.#held || motion !== 'lively') return false
    if (this.#rest > 0) {
      this.#rest -= dt
      return true
    }
    const before = Math.floor(this.#at)
    this.#at += dt * PACE
    const round = long.columns + TAIL
    if (this.#at >= round) {
      this.#at = 0
      this.#rest = REST
    }
    if (Math.floor(this.#at) === before) return true
    this.#write(this.#part(long))
    this.#board.next.delay.fill(0)
    this.#board.go(RUN)
    return true
  }

  /** The part of a long text that can be seen now. */
  #part(long: Writing): Uint8Array {
    const { columns, rows } = this.#board
    const round = long.columns + TAIL
    const lit = new Uint8Array(columns * rows)
    for (let x = 0; x < columns; x++) {
      const source = (Math.floor(this.#at) + x - EDGE + round) % round
      if (source >= long.columns) continue
      for (let y = 0; y < HEIGHT; y++)
        lit[(y + EDGE) * columns + x] = long.lit[y * long.columns + source] ?? 0
    }
    return lit
  }
}
