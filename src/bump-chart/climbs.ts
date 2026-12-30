import type { PlotStyle } from '../chart/plot'
import { dash, fineTrack, runs } from '../chart/shape'
import { Board } from '../engine/board'
import { curve, type Point, type Track } from '../engine/geometry'
import type { Painter } from '../engine/painters/shared'
import { stipple } from '../engine/painters/stipple'
import { type Motion, Wire } from '../engine/wire'

export interface Climb {
  key: string
  /** Shares of the height, one for each moment. `null` where there is none. */
  ys: readonly (number | null)[]
  /** `null` for a quiet one, among many. */
  style: PlotStyle | null
}

/** Room around the plot, so that no strand is cut off. */
export const PAD = 8
/** The same time as `--dz-move-reflow`, which moves the names. */
const MOVE_SECONDS = 0.35
/** Width of the empty strip along a line, which cuts those that it crosses. */
const HALO = 11
const QUIET: PlotStyle = { strands: 1 }
const NOWHERE: Track = { points: [], length: 0 }

/** Not drawn. It takes away what is under the line that comes after it. */
class Cut extends Wire {
  wide = HALO
}

const painter: Painter = (ctx, wire, palette) => {
  if (!(wire instanceof Cut)) return stipple(ctx, wire, palette)
  const [start, ...rest] = wire.track?.points ?? []
  if (!start) return
  ctx.save()
  ctx.globalCompositeOperation = 'destination-out'
  ctx.globalAlpha = 1
  ctx.lineWidth = wire.wide
  ctx.beginPath()
  ctx.moveTo(...start)
  for (const point of rest) ctx.lineTo(...point)
  ctx.stroke()
  ctx.restore()
}

/** Height of a line at a share of the width, as it is drawn. `null` where there is none. */
export function heightAt(ys: readonly (number | null)[], at: number): number | null {
  const place = Math.min(1, Math.max(0, at)) * (ys.length - 1)
  const before = Math.floor(place)
  const from = ys[before] ?? null
  const to = ys[Math.ceil(place)] ?? null
  const t = place - before
  if (from === null || to === null) return t < 0.5 ? from : to
  return from + (to - from) * t * t * (3 - 2 * t)
}

interface Moving {
  climb: Climb
  from: readonly (number | null)[]
  cuts: Cut[]
  wires: Wire[]
}

/** A wire for each thing, level at every moment and with a bend between two of them. */
export class Climbs {
  readonly #board: Board
  /** The board holds this same array. */
  readonly #wires: Wire[] = []
  #all: Moving[] = []
  #size: readonly [number, number] = [0, 0]
  /** From one place to the next, as a share of the height. */
  #between = 1
  #picked: string | null = null
  #t = 1

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      painter,
      tracks: (width, height) => {
        this.#size = [width - 2 * PAD, height - 2 * PAD]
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

  update(climbs: readonly Climb[], between: number): void {
    const old = new Map(this.#all.map((one) => [one.climb.key, one]))
    let moved = false
    this.#all = climbs.map((climb): Moving => {
      const known = old.get(climb.key)
      const same = known !== undefined && known.climb.ys.length === climb.ys.length
      if (same) moved = true
      return {
        climb,
        from: same ? climb.ys.map((y, i) => this.#now(known, i) ?? y) : climb.ys,
        cuts: known?.cuts ?? [],
        wires: known && known.climb.style?.dash === climb.style?.dash ? known.wires : [],
      }
    })
    this.#between = between
    this.#t = moved ? 0 : 1
    this.#place()
    this.#show()
    this.#board.layout()
  }

  /** Lights one line and brings it to the front. The others step back. */
  pick(key: string | null): void {
    if (key === this.#picked) return
    this.#picked = key
    this.#place()
    this.#show()
    this.#board.wake()
  }

  #now({ climb, from }: Moving, moment: number): number | null {
    const to = climb.ys[moment] ?? null
    const start = from[moment] ?? null
    if (to === null || start === null) return to
    return start + (to - start) * (1 - (1 - this.#t) ** 5)
  }

  #light(wire: Wire, { key, style }: Climb): void {
    const picked = this.#picked === key
    wire.color = style?.color
    if (picked) wire.show('lit')
    else wire.show('idle', style && this.#picked === null ? 1 : undefined)
  }

  #show(): void {
    for (const { climb, wires } of this.#all) for (const wire of wires) this.#light(wire, climb)
  }

  #place(): void {
    const [width, height] = this.#size
    if (width <= 0 || height <= 0) return
    const inOrder = [
      ...this.#all.filter(({ climb }) => climb.key !== this.#picked),
      ...this.#all.filter(({ climb }) => climb.key === this.#picked),
    ]
    this.#wires.length = 0
    for (const moving of inOrder) {
      const { climb, cuts, wires } = moving
      const style = climb.style ?? QUIET
      const count = climb.ys.length
      const step = width / Math.max(1, count - 1)
      const places = climb.ys.map((_, i): Point | null => {
        const y = this.#now(moving, i)
        return y === null ? null : [PAD + (count > 1 ? i * step : width / 2), PAD + y * height]
      })
      const lines = runs(places).map((run) => fineTrack(pathOf(run, step)))
      const tracks = lines.flatMap((line) => (style.dash ? dash(line, style.dash) : [line]))
      cuts.length = Math.min(cuts.length, lines.length)
      lines.forEach((track, i) => {
        const cut = cuts[i] ?? new Cut()
        cut.track = track
        cut.wide = Math.min(HALO, this.#between * height * 0.6)
        cuts[i] = cut
      })
      wires.length = Math.min(wires.length, tracks.length)
      tracks.forEach((track, i) => {
        const known = wires[i]
        const wire =
          known ??
          new Wire({ weight: 1.5, swell: 0, sag: 0, gap: 0, still: true, sparks: 0, glow: 0 })
        wire.options.strands = style.strands
        wire.track = track
        if (known) return
        this.#light(wire, climb)
        wire.jump()
        wires.push(wire)
      })
      this.#wires.push(...cuts, ...wires)
    }
  }
}

/** Level around every moment. One with nothing on either side is a short mark. */
function pathOf(run: readonly Point[], step: number): Point[] {
  const [only] = run
  if (only && run.length === 1)
    return [
      [only[0] - 5, only[1]],
      [only[0] + 5, only[1]],
    ]
  const level = Math.min(12, step * 0.14)
  return run.flatMap((point, i): Point[] => {
    const before = run[i - 1]
    if (!before) return [point]
    const [from, to]: [Point, Point] = [
      [before[0] + level, before[1]],
      [point[0] - level, point[1]],
    ]
    return [...(before[1] === point[1] ? [from, to] : curve(from, to)), point]
  })
}
