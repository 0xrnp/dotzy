import { ringLift } from '../dot-field/pattern'
import type { Pen, Scene, Spot } from '../dot-morph/scene'
import type { Cloud } from '../dot-morph/swarm'
import { tonesOf } from '../dot-morph/tones'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { Cloth, type WireClothHang } from './cloth'

/** Pixels between two threads, and between two dots of one. */
const MESH = 25
const PACE = 5.2
/** Pixels that a hand can miss it by. */
const REACH = 34
const DEPTH = 900
const MOST_RINGS = 3
/** The share of the wind for a cloth that somebody wants to read. */
const CALMER = 0.55

export interface NetLook {
  hang: WireClothHang
  wind: number
  color: Tone
  /** It carries words or a picture, and has only small folds, so that they can be read. */
  flat: boolean
}

/** A picture on the cloth: where each dot is, in shares of its width and length. */
interface Print {
  across: Float32Array
  down: Float32Array
  radius: Float32Array
  tone: Uint8Array
}

const INK = 0
const LIGHT = 1

/** Dotted wires that are knotted to a cloth. */
export class Net implements Scene {
  tones: readonly Tone[] = ['ink', 'accent']
  /** Reads what is on the cloth, for a cloth of this size. */
  read: ((width: number, height: number) => Cloud | null) | null = null
  #look: NetLook = { hang: 'top', wind: 1, color: 'accent', flat: false }
  #cloth: Cloth | null = null
  #print: Print | null = null
  /** 1 in the meshes that the picture covers. */
  #covered = new Uint8Array(0)
  #width = 0
  #height = 0
  #size = { left: 0, top: 0, width: 0, height: 0 }
  #onDark = true
  #time = 6
  #moves = false
  #blew = false
  #rings: (Spot & { age: number })[] = []
  /** Where each knot is seen, how near it is, and how much light it has. */
  #x = new Float32Array(0)
  #y = new Float32Array(0)
  #near = new Float32Array(0)
  #light = new Float32Array(0)

  show(look: NetLook): void {
    const old = this.#look
    this.#look = look
    if (old.color !== look.color) this.redraw()
    if (old.hang !== look.hang || old.flat !== look.flat) this.#hang()
  }

  fit(width: number, height: number, onDark: boolean): void {
    this.#onDark = onDark
    if (width !== this.#width || height !== this.#height) {
      this.#width = width
      this.#height = height
      this.#hang()
    } else this.redraw()
  }

  #hang(): void {
    const [width, height] = [this.#width, this.#height]
    if (width === 0) return
    const { hang, wind, flat } = this.#look
    const side = hang === 'side'
    // Room beside and under it for what the wind makes of it.
    const wide = side ? Math.min(width * 0.84, height * 1.3) : width * (hang === 'top' ? 0.78 : 0.9)
    const tall = side
      ? Math.min(height * 0.5, wide * 0.58)
      : height * (hang === 'top' ? 0.74 : 0.49)
    this.#size = {
      left: side ? width * 0.06 : (width - wide) / 2,
      top: side ? height * 0.15 : height * 0.07,
      width: wide,
      height: tall,
    }
    const loose = side ? 1 : hang === 'corners' ? 1.05 : flat ? 1.045 : 1.16
    const mesh = Math.max(17, Math.min(MESH, wide / 17))
    const columns = Math.max(5, Math.round(wide / mesh) + 1)
    const rows = Math.max(4, Math.round(tall / mesh) + 1)
    this.#cloth = new Cloth(columns, rows, this.#size, hang, loose)
    this.#cloth.settle(1.6, side ? 1 : Math.min(1, wind) * (flat ? CALMER : 1))
    this.#moves = false
    this.redraw()
  }

  /** Reads the picture again. */
  redraw(): void {
    const { width, height } = this.#size
    const { color } = this.#look
    const cloth = this.#cloth
    this.tones = ['ink', color]
    this.#print = null
    if (!cloth) return
    this.#covered = new Uint8Array(cloth.columns * cloth.rows)
    const cloud = this.read?.(width, height)
    if (!cloud || cloud.x.length === 0) return
    const parts = Array.from(cloud.color, (n) => ({
      red: n & 255,
      green: (n >> 8) & 255,
      blue: (n >> 16) & 255,
    }))
    const all = tonesOf(parts)
    const known = new Map<Tone, number>()
    for (const tone of all) if (!known.has(tone)) known.set(tone, known.size + 2)
    this.tones = ['ink', color, ...known.keys()]
    this.#print = {
      across: cloud.x.map((n) => n / width),
      down: cloud.y.map((n) => n / height),
      radius: cloud.radius,
      tone: Uint8Array.from(all, (tone) => known.get(tone) ?? INK),
    }
    for (let i = 0; i < cloud.x.length; i++) {
      const column = Math.floor(((cloud.x[i] ?? 0) / width) * (cloth.columns - 1))
      const row = Math.floor(((cloud.y[i] ?? 0) / height) * (cloth.rows - 1))
      this.#covered[row * cloth.columns + column] = 1
    }
  }

  /** Takes hold of it. False when there is nothing to hold at this place. */
  grab({ x, y }: Spot): boolean {
    const knot = this.#cloth?.nearest(x, y, REACH) ?? null
    if (knot === null) return false
    this.#cloth?.hold(knot, x, y)
    this.#ring({ x, y })
    this.#moves = true
    return true
  }

  pull({ x, y }: Spot): void {
    const knot = this.#cloth?.held ?? null
    if (knot === null) return
    this.#cloth?.hold(knot, x, y)
    this.#moves = true
  }

  letGo(): void {
    const knot = this.#cloth?.held ?? null
    if (knot === null) return
    this.#ring({ x: this.#x[knot] ?? 0, y: this.#y[knot] ?? 0 })
    this.#cloth?.letGo()
  }

  stroke({ x, y }: Spot, byX: number, byY: number): void {
    this.#cloth?.stroke(x, y, byX, byY)
    this.#moves = true
  }

  #ring(at: Spot): void {
    this.#rings = [...this.#rings.slice(1 - MOST_RINGS), { ...at, age: 0 }]
  }

  step(dt: number, motion: Motion): boolean {
    const cloth = this.#cloth
    if (!cloth) return false
    if (motion === 'off') {
      cloth.letGo()
      this.#moves = false
      this.#rings = []
      return false
    }
    const { hang, flat, wind: own } = this.#look
    const wind = motion === 'lively' ? own * (flat && hang !== 'side' ? CALMER : 1) : 0
    const blows = wind > 0
    // A wind that stops leaves it as it is, and does not let it fall into other folds.
    if (this.#blew && !blows && cloth.held === null) this.#moves = false
    this.#blew = blows
    if (blows) this.#time += dt
    for (const ring of this.#rings) ring.age += dt
    this.#rings = this.#rings.filter(({ age }) => age < 1.5)
    if (!blows && !this.#moves && this.#rings.length === 0) return false
    // Without a wind it hangs as it was left, until somebody touches it. A flag is then held out
    // by a wind that does not change, or it would fold into its pole.
    const holds = motion !== 'lively' && hang === 'side' ? 1 : wind
    if (blows || this.#moves) this.#moves = cloth.step(dt, this.#time, holds) || cloth.held !== null
    return true
  }

  draw(pen: Pen): void {
    const cloth = this.#cloth
    if (!cloth) return
    this.#see(cloth)
    this.#threads(cloth, pen)
    if (this.#print) this.#paint(cloth, this.#print, pen)
    this.#hooks(cloth, pen)
  }

  #see({ columns, rows, at }: Cloth): void {
    const count = columns * rows
    if (this.#x.length !== count) {
      this.#x = new Float32Array(count)
      this.#y = new Float32Array(count)
      this.#near = new Float32Array(count)
      this.#light = new Float32Array(count)
    }
    const [middleX, middleY] = [this.#width / 2, this.#height * 0.42]
    for (let i = 0; i < count; i++) {
      const z = at[i * 3 + 2] ?? 0
      const near = DEPTH / Math.max(300, DEPTH - z)
      this.#x[i] = middleX + ((at[i * 3] ?? 0) - middleX) * near
      this.#y[i] = middleY + ((at[i * 3 + 1] ?? 0) - middleY) * near
      this.#near[i] = near
      const column = i % columns
      const a = (column > 0 ? i - 1 : i) * 3
      const b = (column < columns - 1 ? i + 1 : i) * 3
      const c = (i >= columns ? i - columns : i) * 3
      const d = (i + columns < count ? i + columns : i) * 3
      const wide = Math.max(1, Math.abs((at[b] ?? 0) - (at[a] ?? 0)))
      const tall = Math.max(1, Math.abs((at[d + 1] ?? 0) - (at[c + 1] ?? 0)))
      const leansX = ((at[b + 2] ?? 0) - (at[a + 2] ?? 0)) / wide
      const leansY = ((at[d + 2] ?? 0) - (at[c + 2] ?? 0)) / tall
      const size = Math.sqrt(leansX * leansX + leansY * leansY + 1)
      // The light comes from the upper left.
      const lit = (0.62 * leansX + 0.3 * leansY + 0.72) / size
      this.#light[i] = smooth((lit - 0.18) / 0.86)
    }
  }

  /** A dot on the cloth, between the four knots of a mesh. */
  #dot(
    pen: Pen,
    knot: number,
    across: number,
    down: number,
    columns: number,
    radius: number,
    quiet: number,
    loud: number,
    tone: number,
  ): void {
    const pa = (1 - across) * (1 - down)
    const pb = across * (1 - down)
    const pc = (1 - across) * down
    const pd = across * down
    // Beyond the last thread there is no knot, and its share is 0.
    const b = pb > 0 ? knot + 1 : knot
    const c = pc > 0 ? knot + columns : knot
    const d = pd > 0 ? knot + columns + 1 : knot
    const xs = this.#x
    const ys = this.#y
    const x = (xs[knot] ?? 0) * pa + (xs[b] ?? 0) * pb + (xs[c] ?? 0) * pc + (xs[d] ?? 0) * pd
    const y = (ys[knot] ?? 0) * pa + (ys[b] ?? 0) * pb + (ys[c] ?? 0) * pc + (ys[d] ?? 0) * pd
    const lights = this.#light
    const light =
      (lights[knot] ?? 0) * pa +
      (lights[b] ?? 0) * pb +
      (lights[c] ?? 0) * pc +
      (lights[d] ?? 0) * pd
    const near = this.#near[knot] ?? 1
    let lift = 0
    for (const ring of this.#rings)
      lift = Math.max(lift, ringLift(Math.hypot(x - ring.x, y - ring.y), ring.age))
    // Ink on a light page is shade.
    const mark = this.#onDark ? light : 1 - light * 0.82
    pen.dot(
      x,
      y,
      radius * near * (0.68 + 0.5 * mark + 0.5 * lift),
      quiet + (loud - quiet) * mark + lift * 0.5,
      lift > 0.3 && tone === INK ? LIGHT : tone,
    )
  }

  #threads(cloth: Cloth, pen: Pen): void {
    const { columns, rows } = cloth
    const { width, height } = this.#size
    const across = Math.max(3, Math.round(width / (columns - 1) / PACE))
    const down = Math.max(3, Math.round(height / (rows - 1) / PACE))
    const covered = this.#covered
    for (let row = 0; row < rows; row++)
      for (let column = 0; column < columns; column++) {
        const knot = row * columns + column
        // Where there is a picture, the wires step back.
        const under = (covered[knot] ?? 0) === 1 || (covered[knot - columns] ?? 0) === 1
        const quiet = under ? 0.1 : 0.16
        const loud = under ? 0.3 : 0.84
        const last = row === rows - 1 || column === columns - 1 || row === 0 || column === 0
        const size = last ? 1.2 : 0.95
        if (column < columns - 1)
          for (let i = 0; i < across; i++)
            this.#dot(pen, knot, i / across, 0, columns, size, quiet, loud, INK)
        if (row < rows - 1)
          for (let i = 1; i < down; i++)
            this.#dot(pen, knot, 0, i / down, columns, size, quiet, loud, INK)
        this.#dot(pen, knot, 0, 0, columns, under ? 1 : 1.55, quiet, Math.min(1, loud * 1.2), INK)
      }
  }

  #paint({ columns, rows }: Cloth, { across, down, radius, tone }: Print, pen: Pen): void {
    for (let i = 0; i < across.length; i++) {
      const u = Math.min(columns - 1.001, Math.max(0, (across[i] ?? 0) * (columns - 1)))
      const v = Math.min(rows - 1.001, Math.max(0, (down[i] ?? 0) * (rows - 1)))
      const [column, row] = [Math.floor(u), Math.floor(v)]
      this.#dot(
        pen,
        row * columns + column,
        u - column,
        v - row,
        columns,
        (radius[i] ?? 0) * 0.94,
        0.5,
        1,
        tone[i] ?? INK,
      )
    }
  }

  /** What it hangs on: a rail with rings, or a pole. */
  #hooks(cloth: Cloth, pen: Pen): void {
    const { left, top, width } = this.#size
    if (cloth.hang === 'side') {
      for (let y = top - 20, i = 0; y < this.#height * 0.985; y += 4.4, i++)
        for (const side of [-1.6, 1.6])
          pen.dot(left - 5 + side, y, 1.35, 0.6 + 0.2 * noise(i + side), INK)
      for (const [x, y] of [
        [0, 0],
        [-3.4, 0],
        [3.4, 0],
        [0, -3.4],
        [0, 3.4],
      ] as const)
        pen.dot(left - 5 + x, top - 27 + y, 1.7, 0.9, LIGHT)
      return
    }
    const y = top - 11
    if (cloth.hang === 'top')
      for (let x = left - 12; x <= left + width + 12; x += 4.4)
        pen.dot(x, y, 1.35, 0.55 + 0.2 * noise(x), INK)
    for (let knot = 0; knot < cloth.columns; knot++) {
      if (!cloth.isHook(knot)) continue
      const x = this.#x[knot] ?? 0
      for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * 2 * Math.PI
        pen.dot(x + Math.cos(angle) * 5, y + 4 + Math.sin(angle) * 6.5, 1.2, 0.85, LIGHT)
      }
    }
  }
}
