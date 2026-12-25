import type { PlotStyle } from '../chart/plot'
import { dash, fineTrack } from '../chart/shape'
import { Board } from '../engine/board'
import type { Point, Track } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, Wire } from '../engine/wire'
import { outline, placeOn } from './shapes'

export interface WebShape {
  key: string
  far: readonly (number | null)[]
  signal: Signal
  style: PlotStyle
}

/** Room around the picture, for strands and light at its edge. */
export const PAD = 12
/** The same time as `--dz-move-reflow`, which moves the areas and the marks. */
const MOVE_SECONDS = 0.35
const NOWHERE: Track = { points: [], length: 0 }

interface Part {
  shape: WebShape
  from: readonly (number | null)[]
  wires: Wire[]
}

/** Draws shapes around a middle as closed wires, and moves them when their values change. */
export class Web {
  readonly #board: Board
  /** The board holds this same array. */
  readonly #wires: Wire[] = []
  #parts: Part[] = []
  #size: readonly [number, number] = [0, 0]
  #t = 1
  #picked: string | null = null

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      tracks: (width, height) => {
        this.#size = [width, height]
        this.#place()
        return this.#wires.map((wire) => wire.track ?? NOWHERE)
      },
      onStep: (dt, now) => {
        if (this.#t === 1) return false
        this.#t = now === 'off' ? 1 : Math.min(1, this.#t + dt / MOVE_SECONDS)
        this.#place()
        return this.#t < 1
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

  update(shapes: readonly WebShape[]): void {
    const first = this.#parts.length === 0
    const known = new Map(this.#parts.map((part) => [part.shape.key, part]))
    this.#parts = shapes.map((shape): Part => {
      const old = known.get(shape.key)
      // A new shape grows out of the middle.
      const from = shape.far.map((far, i) => (old ? (this.#now(old, i) ?? far) : 0))
      return { shape, from, wires: old?.wires ?? [] }
    })
    this.#t = first ? 1 : 0
    this.#place()
    this.#show()
    this.#board.layout()
  }

  /** Lets the other shapes step back. */
  pick(key: string | null): void {
    if (key === this.#picked) return
    this.#picked = key
    this.#show()
    this.#board.wake()
  }

  #now({ shape, from }: Part, axis: number): number | null {
    const to = shape.far[axis] ?? null
    const start = from[axis] ?? null
    if (to === null || start === null) return to
    return start + (to - start) * (1 - (1 - this.#t) ** 5)
  }

  #light(wire: Wire, { key, signal, style }: WebShape): void {
    wire.color = style.color
    // Not broken in two, because a gap would look like a missing value.
    if (signal === 'failed') wire.show('down')
    else if (this.#picked !== null && this.#picked !== key) wire.show('idle')
    else wire.show(signal, signal === 'live' || signal === 'busy' ? undefined : 1)
  }

  #show(): void {
    for (const { shape, wires } of this.#parts) for (const wire of wires) this.#light(wire, shape)
  }

  #place(): void {
    const [width, height] = this.#size
    if (width === 0) return
    const radius = Math.min(width, height) / 2 - PAD
    this.#wires.length = 0
    for (const part of this.#parts) {
      const { shape, wires } = part
      const count = shape.far.length
      const places = shape.far.map((_, i): Point | null => {
        const far = this.#now(part, i)
        if (far === null) return null
        const [x, y] = placeOn(i, count, far * radius)
        return [width / 2 + x, height / 2 + y]
      })
      const tracks = outline(places).flatMap((line) => {
        const [x, y] = line[0] ?? [0, 0]
        const only = line.length === 1
        const path: Point[] = only
          ? [
              [x - 5, y],
              [x + 5, y],
            ]
          : line
        const track = fineTrack(path)
        return shape.style.dash && !only ? dash(track, shape.style.dash) : [track]
      })
      wires.length = Math.min(wires.length, tracks.length)
      tracks.forEach((track, i) => {
        const known = wires[i]
        const wire =
          known ??
          new Wire({ weight: 1.5, swell: 0, sag: 0, gap: 0, still: true, sparks: 0, glow: 0 })
        wire.options.strands = shape.style.strands
        wire.track = track
        if (known) return
        this.#light(wire, shape)
        wire.jump()
        wires.push(wire)
      })
      this.#wires.push(...wires)
    }
  }
}
