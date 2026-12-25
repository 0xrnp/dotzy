import { noise } from '../engine/painters/shared'
import type { Palette } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { Hush } from './words'

/** Behind words a dot keeps this much of its strength and of its size. */
const HUSHED = { strength: 0.2, size: 0.62 }
/** Squares up to this size, as in a wire. Larger dots are round, as in a map. */
const SQUARE = 2.3
/** Pixels from one dot of a tail to the next, as in the traffic of a wire. */
const TAIL = 3.2

/** The same dot is always as uneven, so that it never flickers. */
const GRAIN = Float32Array.from({ length: 256 }, (_, i) => 0.72 + 0.28 * noise(i * 3.7))
export const grain = (i: number) => GRAIN[i & 255] ?? 1

/** Draws dots, and steps back behind words. */
export class Pen {
  hush = new Hush([], { left: 0, top: 0, right: 0, bottom: 0 })
  #ctx: CanvasRenderingContext2D | null = null
  #rest = ''
  #light = ''
  #lit: boolean | null = null

  begin(ctx: CanvasRenderingContext2D, palette: Palette, color: Tone | undefined): void {
    this.#ctx = ctx
    this.#rest = palette.solid(color ?? 'ink')
    this.#light = palette.solid(color ?? 'accent')
    this.#lit = null
  }

  /** `size` is how wide it is, `strength` is from 0 to 1, and `lit` takes the colour of light. */
  dot(x: number, y: number, size: number, strength: number, lit = false, square = false): void {
    const ctx = this.#ctx
    if (!ctx || strength < 0.012) return
    const loud = this.hush.at(x, y)
    const alpha = strength * (HUSHED.strength + (1 - HUSHED.strength) * loud)
    const wide = size * (HUSHED.size + (1 - HUSHED.size) * loud)
    if (this.#lit !== lit) {
      this.#lit = lit
      ctx.fillStyle = lit ? this.#light : this.#rest
    }
    ctx.globalAlpha = Math.min(1, alpha)
    if (square || wide <= SQUARE) {
      ctx.fillRect(x - wide / 2, y - wide / 2, wide, wide)
      return
    }
    ctx.beginPath()
    ctx.arc(x, y, wide / 2, 0, 6.2832)
    ctx.fill()
  }

  /** The head of what runs along a wire. `dx` and `dy` say where it goes, with a length of 1. */
  runner(x: number, y: number, dx: number, dy: number, strength: number): void {
    for (let i = 0; i < 6; i++)
      this.dot(
        x - dx * i * TAIL,
        y - dy * i * TAIL,
        (2.6 - i * 0.3) * 1.15,
        strength * (1 - i / 6),
        true,
        true,
      )
  }
}
