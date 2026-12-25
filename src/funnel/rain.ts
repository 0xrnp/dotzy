import { paperOf, Sheet } from '../dot-morph/sheet'
import { forget, type Moving, wake } from '../engine/loop'
import { noise } from '../engine/painters/shared'
import { readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'

/** Heights of a step and of what is between two of them, in pixels. The style sheet has the same. */
export const STEP = 40
export const BETWEEN = 46
/** Pixels in a second, the same as the traffic on a wire. */
const SPEED = 72
/** Seconds that a dot is seen after it fell out. */
const FALL = 0.75
/** One dot for so many square pixels. */
const ROOM = 210
const MOST = 700
const RADIUS = 1.75
/** The same time as `--dz-move-reflow`, which moves the steps. */
const MOVE_SECONDS = 0.35

export interface Spot {
  x: number
  y: number
  strength: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Half the width of the funnel at a height, as a share of the widest. */
export function halfAt(y: number, wide: readonly number[]): number {
  const row = STEP + BETWEEN
  const step = Math.min(wide.length - 1, Math.max(0, Math.floor(y / row)))
  const here = wide[step] ?? 0
  const past = y - step * row - STEP
  return past <= 0 ? here : mix(here, wide[step + 1] ?? here, Math.min(1, past / BETWEEN))
}

/**
 * Where a dot falls: from the height where the funnel first has room for it to the height where it
 * hits a side. `side` is its place, from -1 to 1. A funnel may get wider again, so there can be more
 * than one such stretch.
 */
export function fallsOf(side: number, wide: readonly number[]): { from: number; to: number }[] {
  const far = Math.abs(side)
  const height = wide.length * (STEP + BETWEEN) - BETWEEN
  const falls: { from: number; to: number }[] = []
  let from = (wide[0] ?? 0) >= far ? 0 : null
  wide.forEach((here, i) => {
    const next = wide[i + 1]
    if (next === undefined || here >= far === next >= far) return
    const y = i * (STEP + BETWEEN) + STEP + ((far - here) / (next - here)) * BETWEEN
    if (from === null) from = y
    else {
      falls.push({ from, to: y })
      from = null
    }
  })
  if (from !== null) falls.push({ from, to: height })
  return falls
}

/** Dots that rain through a funnel. Those that do not go on hit its side, and fall out. */
export class Rain implements Moving {
  readonly #canvas: HTMLCanvasElement
  readonly #box: HTMLElement
  readonly #sheet: Sheet
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  #motion: Motion
  #revision = ''
  #paint: readonly [number, number, number] | null = null
  #color: Tone = 'live'
  #size: readonly [number, number] = [0, 0]
  #from: readonly number[] = []
  #to: readonly number[] = []
  #t = 1
  #time = 0
  #runs = false
  #visible = true
  #gone = false

  constructor(canvas: HTMLCanvasElement, box: HTMLElement, motion: Motion) {
    this.#canvas = canvas
    this.#box = box
    this.#motion = motion
    this.#sheet = new Sheet(canvas)
    this.#resize = new ResizeObserver(() => {
      this.#paint = null
      this.#wake()
    })
    this.#resize.observe(box)
    this.#visibility = new IntersectionObserver((entries) => {
      this.#visible = entries.at(-1)?.isIntersecting ?? true
      this.#wake()
    })
    this.#visibility.observe(canvas)
  }

  adapt(motion: Motion, revision: string): void {
    this.#motion = motion
    if (revision !== this.#revision) this.#paint = null
    this.#revision = revision
    this.#wake()
  }

  /** Runs or stops, with steps of these widths, from 0 to 1. */
  update(wide: readonly number[], color: Tone, runs: boolean): void {
    if (wide.length === this.#to.length && wide.some((n, i) => n !== this.#to[i])) {
      this.#from = this.#wide()
      this.#t = 0
    } else if (wide.length !== this.#to.length) this.#t = 1
    this.#to = wide
    if (color !== this.#color) this.#paint = null
    this.#color = color
    this.#runs = runs
    this.#wake()
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  step(dt: number): boolean {
    if (!this.#visible) return false
    const moves = this.#runs && this.#motion === 'lively'
    this.#t = moves ? Math.min(1, this.#t + dt / MOVE_SECONDS) : 1
    if (moves) this.#time += dt
    this.#draw(moves)
    return moves
  }

  #wake(): void {
    if (!this.#gone && this.#sheet.draws) wake(this)
  }

  #wide(): readonly number[] {
    if (this.#t === 1) return this.#to
    const t = 1 - (1 - this.#t) ** 5
    return this.#to.map((to, i) => mix(this.#from[i] ?? to, to, t))
  }

  #dress(): readonly [number, number, number] | null {
    if (this.#paint) return this.#paint
    const paper = paperOf(this.#box, readPalette(this.#canvas))
    if (paper.width === 0 || paper.height === 0) return null
    this.#size = [paper.width, paper.height]
    this.#sheet.fit(paper.width, paper.height, paper.density)
    const color = paper.paint(this.#color)
    this.#paint = [color & 255, (color >> 8) & 255, (color >> 16) & 255]
    return this.#paint
  }

  #draw(moves: boolean): void {
    const paint = this.#dress()
    if (!paint) return
    const [width, height] = this.#size
    this.#sheet.clear()
    if (moves) {
      const wide = this.#wide()
      const count = Math.min(MOST, Math.round((width * height) / ROOM))
      const loop = height + SPEED * FALL
      for (let i = 0; i < count; i++) {
        const side = noise(i * 7.31) * 2 - 1
        const y =
          (noise(i * 3.17) * loop + this.#time * SPEED * (0.85 + 0.3 * noise(i * 1.9))) % loop
        for (const { from, to } of fallsOf(side, wide)) this.#fall(side, y, from, to, height, paint)
      }
    }
    this.#sheet.show()
  }

  #fall(
    side: number,
    y: number,
    from: number,
    to: number,
    height: number,
    [red, green, blue]: readonly [number, number, number],
  ): void {
    if (y < from) return
    const x = ((side + 1) / 2) * this.#size[0]
    if (y <= to) {
      const strength = Math.min(1, (y - from) / 14)
      this.#sheet.dot(x, y, RADIUS, strength, red, green, blue)
      return
    }
    // At the end of the funnel they have arrived, and are not lost.
    if (to >= height) return
    const age = (y - to) / SPEED / FALL
    if (age >= 1) return
    const out = Math.sign(side) * 26 * age
    this.#sheet.dot(
      x + out,
      to + 20 * age + 34 * age * age,
      RADIUS * (1 - 0.4 * age),
      (1 - age) * 0.9,
      red,
      green,
      blue,
    )
  }
}
