import { Board } from '../engine/board'
import { makeTrack, type Track } from '../engine/geometry'
import { forget, type Moving, wake } from '../engine/loop'
import { type Palette, readPalette } from '../engine/palette'
import { type Motion, type Tone, Wire } from '../engine/wire'
import type { ScatterPoint } from './points'

/** The dots of a mark `reach` dots wide on each side. Every group has a shape of its own. */
const SHAPES: readonly ((x: number, y: number, reach: number) => boolean)[] = [
  () => true,
  (x, y, reach) => Math.max(Math.abs(x), Math.abs(y)) === reach,
  (x, y) => (x + y) % 2 === 0,
  (x, y, reach) => Math.abs(x) + Math.abs(y) <= reach,
  (_, y, reach) => (y + reach) % 2 === 0,
]
export const DOT = 1.9
const APART = 2.9
/** With less room for each point than this, in pixels each way, all are drawn smaller. */
const ROOM = 12
const SMALLEST = 0.42
/** Room around the plot, for the marks at its edge. */
export const PAD = 18
/** The same time as `--dw-move-reflow`. */
const MOVE_SECONDS = 0.35

export const widthOf = (reach: number, scale = 1) => (2 * reach * APART + DOT) * scale
export const scaleFor = (count: number, width: number, height: number) =>
  Math.min(1, Math.max(SMALLEST, Math.sqrt((width * height) / Math.max(1, count)) / ROOM))

/** The dots of a mark, counted from its middle. */
export function dotsOf(look: number, reach: number): (readonly [x: number, y: number])[] {
  const has = SHAPES[look % SHAPES.length] ?? (() => true)
  const steps = Array.from({ length: 2 * reach + 1 }, (_, i) => i - reach)
  return steps.flatMap((x) =>
    steps.flatMap((y) => (has(x, y, reach) ? [[x * APART, y * APART] as const] : [])),
  )
}

export interface CloudFrame {
  points: readonly ScatterPoint[]
  /** One for each group. */
  colors: readonly Tone[]
}

/** Draws thousands of points, and moves them when the data changes. */
export class Cloud implements Moving {
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #sprites = new Map<string, HTMLCanvasElement>()
  #palette: Palette | null = null
  #revision = ''
  #motion: Motion
  #visible = true
  #frame: CloudFrame = { points: [], colors: [] }
  /** Largest first, so that a small point is never hidden under a large one. */
  #order: readonly number[] = []
  #from: ReadonlyMap<string, readonly [number, number]> = new Map()
  #t = 1
  #only: number | null = null
  #scale = 1

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    this.#motion = motion
    this.#resize = new ResizeObserver(this.#redraw)
    this.#visibility = new IntersectionObserver((entries) => {
      this.#visible = entries.at(-1)?.isIntersecting ?? true
      if (this.#visible) this.#paint()
    })
    this.#resize.observe(canvas)
    this.#visibility.observe(canvas)
    // Zooming the page changes the size of a pixel, and not always that of the canvas.
    addEventListener('resize', this.#redraw)
  }

  readonly #redraw = () => this.#paint()

  adapt(motion: Motion, revision: string): void {
    this.#motion = motion
    if (revision === this.#revision) return
    this.#revision = revision
    this.#palette = null
    this.#sprites.clear()
    this.#paint()
  }

  update(frame: CloudFrame): void {
    const before = this.#frame.points
    const moves = before.length > 0 && this.#motion !== 'off' && this.#visible
    this.#from = moves ? new Map(before.map((point) => [point.key, this.#place(point)])) : new Map()
    this.#frame = frame
    this.#order = frame.points
      .map((_, i) => i)
      .sort((a, b) => (frame.points[b]?.reach ?? 0) - (frame.points[a]?.reach ?? 0))
    this.#sprites.clear()
    this.#t = moves ? 0 : 1
    if (moves) wake(this)
    else this.#paint()
  }

  /** Lets the other groups step back. */
  show(only: number | null): void {
    if (only === this.#only) return
    this.#only = only
    this.#paint()
  }

  step(dt: number): boolean {
    this.#t = this.#visible ? Math.min(1, this.#t + dt / MOVE_SECONDS) : 1
    this.#paint()
    return this.#t < 1
  }

  destroy(): void {
    forget(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
    removeEventListener('resize', this.#redraw)
  }

  #place({ key, at }: ScatterPoint): readonly [number, number] {
    const from = this.#from.get(key)
    if (!from || this.#t === 1) return at
    const t = 1 - (1 - this.#t) ** 5
    return [from[0] + (at[0] - from[0]) * t, from[1] + (at[1] - from[1]) * t]
  }

  #sprite(look: number, reach: number, scale: number, density: number): HTMLCanvasElement {
    const name = `${look} ${reach}`
    const known = this.#sprites.get(name)
    if (known) return known
    const sprite = document.createElement('canvas')
    const size = Math.ceil((widthOf(reach, scale) + 2) * density)
    sprite.width = sprite.height = size
    const ctx = sprite.getContext('2d')
    if (ctx) {
      ctx.fillStyle = this.#palette?.solid(this.#frame.colors[look] ?? 'accent') ?? ''
      const zoom = density * scale
      ctx.setTransform(zoom, 0, 0, zoom, size / 2, size / 2)
      for (const [x, y] of dotsOf(look, reach)) ctx.fillRect(x - DOT / 2, y - DOT / 2, DOT, DOT)
    }
    this.#sprites.set(name, sprite)
    return sprite
  }

  #paint(): void {
    const ctx = this.#ctx
    const { clientWidth, clientHeight } = this.#canvas
    if (!ctx || clientWidth === 0) return
    const density = Math.min(2, devicePixelRatio || 1)
    const width = Math.round(clientWidth * density)
    const height = Math.round(clientHeight * density)
    if (this.#canvas.width !== width || this.#canvas.height !== height) {
      this.#canvas.width = width
      this.#canvas.height = height
    } else ctx.clearRect(0, 0, width, height)
    this.#palette ??= readPalette(this.#canvas)
    const { points } = this.#frame
    const inner = [clientWidth - 2 * PAD, clientHeight - 2 * PAD] as const
    const scale = scaleFor(points.length, ...inner)
    if (scale * density !== this.#scale) this.#sprites.clear()
    this.#scale = scale * density
    const fade = 1 - (1 - this.#t) ** 5
    const crowded = scale < 1 ? 0.75 : 0.9
    for (const front of this.#only === null ? [true] : [false, true]) {
      for (const i of this.#order) {
        const point = points[i]
        if (!point) continue
        const { group, reach, key } = point
        if (this.#only !== null && (group === this.#only) !== front) continue
        const [x, y] = this.#place(point)
        const sprite = this.#sprite(group, reach, scale, density)
        const arrives = this.#t < 1 && !this.#from.has(key) ? fade : 1
        ctx.globalAlpha = (front ? crowded : 0.16) * arrives
        ctx.drawImage(
          sprite,
          Math.round((PAD + x * inner[0]) * density - sprite.width / 2),
          Math.round((PAD + y * inner[1]) * density - sprite.height / 2),
        )
      }
    }
    ctx.globalAlpha = 1
  }
}

/** Two wires that lead from the point being read to both axes. */
export class Leads {
  readonly #board: Board
  readonly #wires: Wire[] = []
  readonly #all = [0, 1].map(
    () => new Wire({ strands: 1, swell: 0, gap: 0, glow: 10, still: true }),
  )
  #size: readonly [number, number] = [0, 0]
  #at: [number, number] = [0, 0]
  #to: readonly [number, number] | null = null

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      tracks: (width, height) => {
        this.#size = [width, height]
        return this.#tracks()
      },
      onStep: (dt, now) => {
        const to = this.#to
        if (!to) return false
        const ease = now === 'off' ? 1 : 1 - Math.exp(-dt * 26)
        const gaps = [to[0] - this.#at[0], to[1] - this.#at[1]] as const
        const arrived = Math.max(Math.abs(gaps[0]), Math.abs(gaps[1])) < 0.0005
        this.#at = arrived ? [...to] : [this.#at[0] + gaps[0] * ease, this.#at[1] + gaps[1] * ease]
        this.#tracks()
        return !arrived
      },
    })
  }

  adapt(motion: Motion, revision: string): void {
    this.#board.update({ motion })
    this.#board.refresh(revision)
  }

  destroy(): void {
    this.#board.destroy()
  }

  /** `null` takes them away. */
  lead(to: readonly [number, number] | null): void {
    if (to && !this.#to) {
      this.#at = [...to]
      this.#wires.push(...this.#all)
      for (const wire of this.#all) {
        wire.show('idle')
        wire.jump()
        wire.show('lit')
      }
    }
    if (!to) this.#wires.length = 0
    this.#to = to
    this.#board.layout()
  }

  #tracks(): Track[] {
    const [width, height] = this.#size
    const x = PAD + this.#at[0] * (width - 2 * PAD)
    const y = PAD + this.#at[1] * (height - 2 * PAD)
    const tracks = [
      makeTrack([
        [x, y],
        [PAD, y],
      ]),
      makeTrack([
        [x, y],
        [x, height - PAD],
      ]),
    ]
    this.#all.forEach((wire, i) => {
      wire.track = tracks[i] ?? null
    })
    return this.#wires.length > 0 ? tracks : []
  }
}
