import { paperOf, Sheet } from '../dot-morph/sheet'
import { forget, type Moving, wake } from '../engine/loop'
import { readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import type { Cut, Placed, View } from './days'

/** Room around the picture for dots at its edge. */
export const PAD = 3
/** Room for volumes under the prices, and what is between the two. */
export const VOLUME = 44
export const BETWEEN = 16
/** Pixels from dot to dot in a candle. */
const APART = 2.8
const RADIUS = 1.1
/** Share of its place that a candle takes. */
const WIDE = 0.62
/** Columns of dots. Odd, so that the line from high to low is in the middle. */
const MOST_COLUMNS = 9
/** The same time as `--dz-move-reflow`, which moves the numbers. */
const MOVE_SECONDS = 0.35

export interface CandlesFrame extends Omit<Cut, 'ticks'> {
  up: Tone
  down: Tone
}

type Paint = readonly [number, number, number]

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** How many columns of dots a candle has when the next one is so many pixels away. */
export function columnsFor(pitch: number): number {
  const fit = Math.floor((pitch * WIDE) / APART) + 1
  return Math.min(MOST_COLUMNS, Math.max(3, fit % 2 === 0 ? fit - 1 : fit))
}

const mixView = (a: View, b: View, t: number): View => ({
  left: mix(a.left, b.left, t),
  right: mix(a.right, b.right, t),
  low: mix(a.low, b.low, t),
  high: mix(a.high, b.high, t),
  volume: mix(a.volume, b.volume, t),
})

const mixCandle = (a: Placed, b: Placed, t: number): Placed => ({
  ...b,
  open: mix(a.open, b.open, t),
  high: mix(a.high, b.high, t),
  low: mix(a.low, b.low, t),
  close: mix(a.close, b.close, t),
  volume: b.volume === null ? null : mix(a.volume ?? 0, b.volume, t),
})

/**
 * Draws candles as dots: an outline for a day that went up, all dots for one that went down, and a
 * quiet line for one that ended where it began.
 */
export class Candles implements Moving {
  readonly #canvas: HTMLCanvasElement
  readonly #box: HTMLElement
  readonly #sheet: Sheet
  readonly #resize: ResizeObserver
  #motion: Motion
  #revision = ''
  #paints: { up: Paint; down: Paint; quiet: Paint } | null = null
  #size: readonly [number, number] = [0, 0]
  #frame: CandlesFrame | null = null
  /** What was shown when the last change came: the view, and candles that are still there. */
  #from: { view: View; gaps: boolean; candles: ReadonlyMap<number, Placed> } | null = null
  #t = 1
  #gone = false

  constructor(canvas: HTMLCanvasElement, box: HTMLElement, motion: Motion) {
    this.#canvas = canvas
    this.#box = box
    this.#motion = motion
    this.#sheet = new Sheet(canvas)
    this.#resize = new ResizeObserver(() => {
      this.#paints = null
      this.#wake()
    })
    this.#resize.observe(box)
  }

  adapt(motion: Motion, revision: string): void {
    this.#motion = motion
    if (revision !== this.#revision) this.#paints = null
    this.#revision = revision
    this.#wake()
  }

  update(frame: CandlesFrame): void {
    if (this.#frame) {
      const { view, candles } = this.#shown(this.#frame)
      this.#from = {
        view,
        gaps: this.#frame.gaps,
        candles: new Map(candles.map((candle) => [candle.from, candle])),
      }
      this.#t = 0
    }
    this.#frame = frame
    this.#paints = null
    this.#wake()
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#resize.disconnect()
  }

  step(dt: number): boolean {
    this.#t = this.#motion === 'off' ? 1 : Math.min(1, this.#t + dt / MOVE_SECONDS)
    this.#draw()
    return this.#t < 1
  }

  #wake(): void {
    if (!this.#gone && this.#sheet.draws) wake(this)
  }

  #shown(frame: CandlesFrame): Pick<CandlesFrame, 'view' | 'candles'> {
    const from = this.#from
    if (!from || this.#t === 1) return frame
    const t = 1 - (1 - this.#t) ** 5
    const { left, right } = frame.view
    return {
      view: {
        ...mixView(from.view, frame.view, t),
        // With and without gaps, places are counted differently, and nothing is between the two.
        ...(from.gaps === frame.gaps ? {} : { left, right }),
      },
      candles: frame.candles.map((candle) => {
        const old = from.candles.get(candle.from)
        // One that holds other days than before is another candle.
        return old?.at === candle.at ? mixCandle(old, candle, t) : candle
      }),
    }
  }

  #dress({ up, down }: CandlesFrame) {
    if (this.#paints) return this.#paints
    const paper = paperOf(this.#box, readPalette(this.#canvas))
    if (paper.width === 0 || paper.height === 0) return null
    this.#size = [paper.width - 2 * PAD, paper.height - 2 * PAD]
    this.#sheet.fit(paper.width, paper.height, paper.density)
    const paint = (tone: Tone): Paint => {
      const color = paper.paint(tone)
      return [color & 255, (color >> 8) & 255, (color >> 16) & 255]
    }
    this.#paints = { up: paint(up), down: paint(down), quiet: paint('var(--dz-quiet)') }
    return this.#paints
  }

  #draw(): void {
    const frame = this.#frame
    const paints = frame && this.#dress(frame)
    if (!paints) return
    const { view, candles } = this.#shown(frame)
    const [width, height] = this.#size
    const prices = view.volume > 0 ? height - VOLUME - BETWEEN : height
    const perSlot = width / (view.right - view.left)
    const columns = columnsFor(frame.merged * perSlot)
    const yOf = (value: number) =>
      PAD + (1 - (value - view.low) / (view.high - view.low || 1)) * prices

    this.#sheet.clear()
    for (const candle of candles) {
      const x = PAD + (candle.at - view.left) * perSlot
      const { open, close, high, low, volume } = candle
      const rises = close > open
      const paint = rises ? paints.up : close < open ? paints.down : paints.quiet
      const [top, bottom] = [yOf(Math.max(open, close)), yOf(Math.min(open, close))]
      this.#column(x, yOf(high), top - APART, paint, 0.75)
      this.#column(x, bottom + APART, yOf(low), paint, 0.75)
      this.#body(x, top, bottom, columns, rises, paint)
      if (volume !== null && view.volume > 0) {
        const base = PAD + height
        const y = base - (volume / view.volume) * VOLUME
        this.#body(x, y, base, columns, false, paints.quiet, 0.85)
      }
    }
    this.#sheet.show()
  }

  #column(x: number, top: number, bottom: number, paint: Paint, strength: number): void {
    for (let y = top; y <= bottom; y += APART) this.#sheet.dot(x, y, RADIUS, strength, ...paint)
  }

  #body(
    x: number,
    top: number,
    bottom: number,
    columns: number,
    hollow: boolean,
    paint: Paint,
    strength = 1,
  ): void {
    // Whole rows between both ends, so that the first and the last dot say the exact price.
    const rows = Math.round((bottom - top) / APART)
    const left = x - ((columns - 1) / 2) * APART
    for (let row = 0; row <= rows; row++) {
      const y = rows === 0 ? (top + bottom) / 2 : top + ((bottom - top) * row) / rows
      const edge = row === 0 || row === rows
      for (let column = 0; column < columns; column++) {
        if (hollow && !edge && column > 0 && column < columns - 1) continue
        this.#sheet.dot(left + column * APART, y, RADIUS, strength, ...paint)
      }
    }
  }
}
