import { paperOf, Sheet } from '../dot-morph/sheet'
import { forget, type Moving, wake } from '../engine/loop'
import { readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { footOf, GRID, heightAt, type Ridge, type Room } from './curves'

/** Room around the picture, for dots at its edge and for the swell of the highest row. */
export const PAD = 14
/** Pixels from one dot of a line to the next. */
const APART = 3.2
const RADIUS = 1.3
/** The dots under a line: how far apart, and how strong the first ones are. */
const BODY = 6.4
const FAINT = 0.42
/** Lines closer to the one in front of them than this are hidden by it. */
const HIDDEN = 2
/** Around the pointer, in pixels, and how much a line rises there at the most. */
const REACH = 64
const SWELL = 11
/** The same time as `--dz-move-reflow`, which moves the names. */
const MOVE_SECONDS = 0.35

export interface RidgesFrame {
  rows: readonly Pick<Ridge, 'key' | 'heights'>[]
  room: Room
  color: Tone
}

type Paint = readonly [red: number, green: number, blue: number]

/** Draws curves as lines of dots, one behind the other. Each hides what is behind it. */
export class Ridges implements Moving {
  readonly #canvas: HTMLCanvasElement
  readonly #box: HTMLElement
  readonly #sheet: Sheet
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  #motion: Motion
  #revision = ''
  #paint: Paint | null = null
  #width = 0
  #frame: RidgesFrame | null = null
  /** What was shown when the last change came, by the keys of the rows. */
  #from: ReadonlyMap<string, Float32Array> = new Map()
  #t = 1
  #picked: { row: number; at: number | null } | null = null
  #pointer: readonly [x: number, y: number] | null = null
  /** Where the swell is, and how much there is of it. It follows the pointer a little late. */
  #at: readonly [x: number, y: number] = [0, 0]
  #swell = 0
  /** The highest line in front, for every pixel across. */
  #sky = new Float32Array(0)
  #visible = true
  #gone = false

  constructor(canvas: HTMLCanvasElement, box: HTMLElement, motion: Motion) {
    this.#canvas = canvas
    this.#box = box
    this.#motion = motion
    this.#sheet = new Sheet(canvas)
    this.#resize = new ResizeObserver(() => this.#dirty())
    try {
      // Also tells of a zoom or another screen, where the size in CSS stays the same.
      this.#resize.observe(box, { box: 'device-pixel-content-box' })
    } catch {
      this.#resize.observe(box)
    }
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

  update(frame: RidgesFrame): void {
    const old = this.#frame
    if (old) {
      this.#from = new Map(old.rows.map(({ key, heights }) => [key, this.#now(key, heights)]))
      this.#t = 0
    }
    this.#frame = frame
    this.#dirty()
  }

  /** Lights a row, and marks a place on it. */
  pick(picked: { row: number; at: number | null } | null): void {
    this.#picked = picked
    this.#wake()
  }

  /** Where the pointer is, in pixels from the corner of the picture. */
  point(at: readonly [x: number, y: number] | null): void {
    // It rises where the pointer is, and does not come there from where it last was.
    if (at && this.#swell < 0.02) this.#at = at
    this.#pointer = at
    this.#wake()
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  step(dt: number): boolean {
    if (!this.#visible) {
      this.#t = 1
      return false
    }
    this.#t = this.#motion === 'off' ? 1 : Math.min(1, this.#t + dt / MOVE_SECONDS)
    const follows = this.#follow(dt)
    this.#draw()
    return this.#t < 1 || follows
  }

  #follow(dt: number): boolean {
    if (this.#motion !== 'lively') {
      this.#swell = 0
      return false
    }
    const wanted = this.#pointer ? 1 : 0
    this.#swell += (wanted - this.#swell) * (1 - Math.exp(-dt * (wanted ? 9 : 5)))
    if (Math.abs(wanted - this.#swell) < 0.01) this.#swell = wanted
    let far = 0
    if (this.#pointer) {
      const [x, y] = this.#at
      const [dx, dy] = [this.#pointer[0] - x, this.#pointer[1] - y]
      const share = 1 - Math.exp(-dt * 12)
      far = Math.hypot(dx, dy)
      this.#at = far < 0.3 ? this.#pointer : [x + dx * share, y + dy * share]
    }
    return this.#swell !== wanted || far >= 0.3
  }

  #dirty(): void {
    this.#paint = null
    this.#wake()
  }

  #wake(): void {
    if (!this.#gone && this.#sheet.draws) wake(this)
  }

  #now(key: string, to: Float32Array): Float32Array {
    const from = this.#from.get(key)
    if (this.#t === 1 || !from) return to
    const share = 1 - (1 - this.#t) ** 5
    return to.map((height, i) => {
      const start = from[i] ?? height
      return Number.isNaN(start) ? height : start + (height - start) * share
    })
  }

  #dress(color: Tone): Paint | null {
    if (this.#paint) return this.#paint
    const paper = paperOf(this.#box, readPalette(this.#canvas))
    if (paper.width === 0 || paper.height === 0) return null
    this.#width = paper.width - 2 * PAD
    this.#sheet.fit(paper.width, paper.height, paper.density)
    const all = paper.paint(color)
    this.#paint = [all & 255, (all >> 8) & 255, (all >> 16) & 255]
    return this.#paint
  }

  #draw(): void {
    const frame = this.#frame
    const paint = frame && this.#dress(frame.color)
    if (!paint || this.#width <= 0) return
    const { rows, room } = frame
    const width = this.#width
    const columns = Math.max(1, Math.round(width / APART))
    if (this.#sky.length !== columns + 1) this.#sky = new Float32Array(columns + 1)
    this.#sky.fill(Number.POSITIVE_INFINITY)
    this.#sheet.clear()
    // From the front to the back, so that a dot that is hidden is never drawn.
    for (let row = rows.length - 1; row >= 0; row--) {
      const one = rows[row]
      if (one) this.#line(row, this.#now(one.key, one.heights), rows.length, room, columns, paint)
    }
    this.#sheet.show()
  }

  /** How far a line rises at a place, because the pointer is near. */
  #lift(x: number, foot: number, height: number): number {
    if (this.#swell === 0) return 0
    const across = (x - this.#at[0]) / REACH
    const down = (foot - height / 2 - this.#at[1]) / REACH
    const near = Math.exp(-2.2 * (across * across + down * down))
    // What is flat rises as well, but less, so that the picture is not torn.
    return SWELL * near * this.#swell * (0.35 + 0.65 * Math.min(1, height / 24))
  }

  #line(
    row: number,
    heights: Float32Array,
    count: number,
    room: Room,
    columns: number,
    paint: Paint,
  ): void {
    const foot = footOf(row, count, room)
    const picked = this.#picked?.row === row
    const strength = picked ? 1 : this.#picked ? 0.4 : 0.88
    const radius = picked ? RADIUS * 1.2 : RADIUS
    const pitch = this.#width / columns
    const sky = this.#sky
    let lastY = Number.NaN
    let lastSky = Number.POSITIVE_INFINITY
    for (let column = 0; column <= columns; column++) {
      const x = column * pitch
      const front = sky[column] ?? 0
      const share = heightAt(heights, column / columns)
      if (Number.isNaN(share)) {
        lastY = Number.NaN
        lastSky = front
        continue
      }
      const height = share * room.rise
      const y = foot - height - this.#lift(x, foot, height)
      // On a steep part, dots stand between this one and the last.
      const more = Number.isNaN(lastY)
        ? 0
        : Math.floor(Math.hypot(pitch, y - lastY) / (APART * 1.15))
      for (let k = more; k >= 0; k--) {
        const back = more === 0 ? 0 : k / (more + 1)
        const dotY = y + (Number.isNaN(lastY) ? 0 : (lastY - y) * back)
        const limit = back > 0.5 ? lastSky : front
        if (picked || dotY < limit - HIDDEN)
          this.#sheet.dot(PAD + x - back * pitch, PAD + dotY, radius, strength, ...paint)
      }
      // A little of what is under the line, fading, so that a row is a body and not a thread.
      if (column % 2 === 0) {
        const end = Math.min(foot, front - HIDDEN)
        const fade = Math.max(BODY, room.rise * 0.55)
        for (let down = BODY; y + down < end && down < fade; down += BODY)
          this.#sheet.dot(
            PAD + x,
            PAD + y + down,
            RADIUS * 0.72,
            strength * FAINT * (1 - down / fade),
            ...paint,
          )
      }
      sky[column] = Math.min(front, y)
      lastY = y
      lastSky = front
    }
    const at = picked ? this.#picked?.at : null
    if (at === null || at === undefined) return
    const share = heightAt(heights, Math.round(at * (GRID - 1)) / (GRID - 1))
    if (Number.isNaN(share)) return
    const height = share * room.rise
    const x = at * this.#width
    this.#sheet.dot(PAD + x, PAD + foot - height - this.#lift(x, foot, height), 5, 1, ...paint)
  }
}
