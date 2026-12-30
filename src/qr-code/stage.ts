import { DotBoard, type Move, WHOLE } from '../dot-board'
import type { Motion } from '../engine/wire'
import { CORNER, type Code, LIGHT, QUIET } from './code'

/** The dots run into each other. A simple scanner misses every third code when there are gaps. */
const DOT = 1.1
/**
 * The least share of its room that a code of dots takes. Its dots are whole pixels, so on a screen
 * with few of them a fine code would get much smaller, and hard to scan.
 */
const LEAST = 0.8
const ARRIVE: Move = { seconds: 0.4, ease: 'pop' }
const CHANGE: Move = { seconds: 0.3, ease: 'settle' }
/** Seconds the wave takes from one corner to the other. */
const CROSSING = 0.5

/** Draws a code with dots, which grow or shrink into the next one. */
export class CodeStage {
  readonly #board: DotBoard
  #code: Code | null = null
  /** It was in the HTML of a server, so it is there already and does not arrive. */
  #there: boolean

  /** `onScreen` runs after the page was zoomed. Then `draw` again. */
  constructor(canvas: HTMLCanvasElement, motion: Motion, wasThere: boolean, onScreen: () => void) {
    this.#there = wasThere
    // Without grain, because every dot has to be as dark as the others.
    this.#board = new DotBoard(canvas, { columns: 1, rows: 1, gap: 1, motion, grain: 0, onScreen })
  }

  /**
   * `width` is that of the whole panel, with the empty edge. False when the code would be too small
   * in dots, and is better left as it is.
   */
  draw(code: Code, width: number): boolean {
    const gap = width / (code.size + 2 * QUIET)
    const pixels = gap * Math.min(3, devicePixelRatio || 1)
    if (Math.floor(pixels + 0.01) < pixels * LEAST) return false
    const before = this.#code
    this.#board.update({
      columns: code.size,
      rows: code.size,
      gap,
    })
    if (code === before) return true
    this.#code = code
    if (before) this.#go(code, CHANGE)
    else if (this.#there) {
      this.#go(code)
      this.#board.settle()
    } else this.#board.whenSeen(() => this.#code && this.#go(this.#code, ARRIVE))
    return true
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  destroy(): void {
    this.#board.destroy()
  }

  #go({ size, modules }: Code, move?: Move): void {
    const { next } = this.#board
    const tone = this.#board.tone('currentColor')
    modules.forEach((module, dot) => {
      const column = dot % size
      next.size[dot] = module === LIGHT ? 0 : module === CORNER ? WHOLE : DOT
      next.strength[dot] = module === LIGHT ? 0 : 1
      next.tone[dot] = tone
      next.delay[dot] = move
        ? ((column + (dot - column) / size) / Math.max(1, 2 * size)) * CROSSING
        : 0
    })
    this.#board.go(move)
  }
}
