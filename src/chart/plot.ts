import { Board } from '../engine/board'
import { curve, type Point, type Track } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'
import { clip, type Dots, dash, fineTrack, pointAt, runs, shareAt, smooth, thinTo } from './shape'

export interface PlotStyle {
  strands: WireOptions['strands']
  /** Its own colour. The first line has none, and takes the colour of what it says. */
  color?: Tone | undefined
  /** Lengths of a dash, the space after it, and so on, in pixels. */
  dash?: readonly number[]
}

/** The colour is not part of it, because wires can change that. */
const sameKind = (a: PlotStyle, b: PlotStyle) => a.strands === b.strands && a.dash === b.dash

export interface PlotLine {
  id: string
  /** The value along x of each point, in order. Says which old point a new one was. */
  xs: readonly number[]
  /** Shares of the plot, with y down. */
  points: Dots
  signal: Signal
  style: PlotStyle
  /** Height of the line's label, right of the plot. A short wire joins the two. */
  lead?: number | undefined
  /** Finds an element over the plot, which is clipped to what lies between the line and `floor`. */
  area?: (() => HTMLElement | undefined) | undefined
}

export interface PlotFrame {
  lines: readonly PlotLine[]
  /** First and last value along x. `null` when the lines are not data yet. */
  domain: readonly [number, number] | null
  /** Height that an area is filled from, as a share of the plot. */
  floor?: number | undefined
  /** Width of the leads, right of the plot. */
  leadRoom?: number | undefined
}

export interface PlotOptions {
  motion: Motion
  /** Room around the plot on the canvas, so that strands and light are not cut off. */
  pad: number
  weight: number
}

interface Moving {
  line: PlotLine
  /** What is drawn on the way from one shape to the next. Thinned, unlike the points of `line`. */
  xs: readonly number[]
  from: Dots
  to: Dots
  /** The plot width it was thinned for. */
  thinnedFor: number
  wires: Wire[]
  lead: Wire | null
}

/** The same time as `--dz-move-reflow`, which moves the axis and the labels. */
const MOVE_SECONDS = 0.35
/** Longest that all the strands together may be, in pixels, which bounds the cost of a frame. */
const MOST_INK = 150_000
/** Points closer than this are joined straight, by fewer strands, or the line would be a smear. */
const CROWDED = 9
const NOWHERE: Track = { points: [], length: 0 }

/** Never drawn. It is first on the board and moves the others, so they share its loop. */
class Mover extends Wire {
  t = 1
  readonly #move: () => void
  constructor(move: () => void) {
    super()
    this.#move = move
  }
  override step(dt: number, motion: Motion): boolean {
    if (this.t === 1) return false
    this.t = motion === 'off' ? 1 : Math.min(1, this.t + dt / MOVE_SECONDS)
    this.#move()
    return this.t < 1
  }
}

const same = (a: Dots, b: Dots) =>
  a.length === b.length && a.every((p, i) => p?.[0] === b[i]?.[0] && p?.[1] === b[i]?.[1])

const mix = (from: Dots, to: Dots, t: number): Dots => {
  if (t === 1) return to
  // Within 3% of the curve of `--dz-move-reflow`, so labels and lines move as one.
  const k = 1 - (1 - t) ** 5
  return to.map((b, i) => {
    const a = from[i]
    return a && b ? [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k] : b
  })
}

/** Draws lines of data as wires on one board, and moves them when the data changes. */
export class LinePlot {
  readonly #board: Board
  readonly #mover = new Mover(() => this.#place())
  /** The board holds this same array, so a line can gain or lose wires while it moves. */
  readonly #wires: Wire[] = [this.#mover]
  readonly #options: PlotOptions
  #frame: PlotFrame = { lines: [], domain: null }
  #moving: Moving[] = []
  #size: readonly [number, number] = [0, 0]
  #light: number | null = null
  #traveling = false

  constructor(canvas: HTMLCanvasElement, options: PlotOptions) {
    this.#options = options
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion: options.motion,
      tracks: (width, height) => {
        this.#size = [width, height]
        this.#place()
        return this.#wires.map((wire) => wire.track ?? NOWHERE)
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

  update(frame: PlotFrame): void {
    const [oldMin, oldMax] = this.#frame.domain ?? [0, 0]
    const [min, max] = frame.domain ?? [0, 0]
    const overlap = Math.min(max, oldMax) - Math.max(min, oldMin)
    // The same stretch of time or numbers slides along x. Anything else bends in place.
    const slides = overlap > 0 && overlap >= Math.min(max - min, oldMax - oldMin) / 2
    const toOld = (x: number) => (x - oldMin) / (oldMax - oldMin || 1)
    const traveling = this.#mover.t < 1
    let moved = false

    this.#moving = frame.lines.map((line): Moving => {
      const old = this.#moving.find((m) => m.line.id === line.id)
      const moving: Moving = {
        line,
        xs: line.xs,
        from: line.points,
        to: line.points,
        thinnedFor: 0,
        wires: old && sameKind(old.line.style, line.style) ? old.wires : [],
        lead: old?.lead ?? null,
      }
      if (!old || old.line.points.length === 0) return moving
      // It may still be on its way there, so it goes on from where it is.
      if (same(old.line.points, line.points)) return traveling ? { ...old, line } : moving
      moved = true
      const drawn = mix(old.from, old.to, this.#mover.t)
      const places = slides ? old.xs : drawn.map((p, i) => p?.[0] ?? toOld(old.xs[i] ?? 0))
      moving.from = line.points.map((point, i) => {
        if (!point) return null
        const x = line.xs[i] ?? 0
        if (!slides) return pointAt(places, drawn, point[0]) ?? point
        return pointAt(places, drawn, x) ?? [toOld(x), point[1]]
      })
      if (slides) {
        // What leaves on the left goes on being drawn until it is out of sight.
        const first = line.xs[0] ?? 0
        const leaving = old.xs.flatMap((x, i) => {
          const point = drawn[i]
          return x < first && point && point[0] > -0.1 ? [{ x, point }] : []
        })
        moving.xs = [...leaving.map(({ x }) => x), ...line.xs]
        moving.from = [...leaving.map(({ point }) => point), ...moving.from]
        moving.to = [
          ...leaving.map(({ x, point }): Point => [(x - min) / (max - min || 1), point[1]]),
          ...line.points,
        ]
      }
      return moving
    })
    this.#frame = frame
    if (moved) this.#mover.t = 0
    this.#place()
    this.light(this.#light)
  }

  /** Lights every line from its start up to `at`, a share of the width. `null` puts it out. */
  light(at: number | null): void {
    this.#light = at
    for (const { line, wires, lead } of this.#moving) {
      for (const wire of wires) this.#show(wire, line)
      if (!lead) continue
      lead.color = line.style.color
      lead.show(line.signal)
    }
    this.#board.wake()
  }

  #show(wire: Wire, { signal, style }: PlotLine): void {
    wire.color = style.color
    // A line keeps its shape when it fails, because a drooping line would show values that never
    // were, and so would one that keeps swaying. The lead to its label is what breaks.
    if (signal === 'failed') wire.show('down')
    else if (signal === 'busy' || !wire.track) wire.show(signal)
    // Fully lit, so that the data stands out. A live one is not, or its traffic could not be seen.
    else if (this.#light === null) wire.show(signal, signal === 'live' ? undefined : 1)
    else {
      const { pad } = this.#options
      const { leadRoom = 0 } = this.#frame
      const x = pad + this.#light * (this.#size[0] - 2 * pad - leadRoom)
      wire.show(signal, shareAt(wire.track, x))
    }
  }

  #thin(moving: Moving, width: number, height: number): void {
    if (moving.thinnedFor === width) return
    const [min, max] = this.#frame.domain ?? [0, 1]
    const scale = width / (max - min || 1)
    const kept = thinTo(
      moving.xs.map((x) => x * scale),
      moving.to.map((p) => (p ? [p[0] * width, p[1] * height] : null)),
      MOST_INK / 2 / this.#moving.length,
    )
    moving.xs = kept.map((i) => moving.xs[i] ?? 0)
    moving.from = kept.map((i) => moving.from[i] ?? null)
    moving.to = kept.map((i) => moving.to[i] ?? null)
    moving.thinnedFor = width
  }

  #place(): void {
    const { pad, weight } = this.#options
    const { leadRoom = 0 } = this.#frame
    const width = this.#size[0] - 2 * pad - leadRoom
    const height = this.#size[1] - 2 * pad
    if (width <= 0 || height <= 0) return
    const { t } = this.#mover
    const arrived = t === 1 && this.#traveling
    this.#traveling = t < 1
    this.#wires.length = 1

    for (const moving of this.#moving) {
      const { line } = moving
      const { style } = line
      if (arrived || (t === 1 && moving.thinnedFor !== width)) {
        // Back to all the points, without the ones that left.
        moving.thinnedFor = 0
        Object.assign(moving, { xs: line.xs, from: line.points, to: line.points })
      }
      this.#thin(moving, width, height)
      const crowded = width / Math.max(1, line.points.length - 1) < CROWDED
      const strands = crowded && style.strands === 3 ? 2 : style.strands
      const now = mix(moving.from, moving.to, t)
      const right = pad + width
      const paths = runs(now.map((p) => (p ? [pad + p[0] * width, pad + p[1] * height] : null)))
        .map((run) => clip(crowded ? run : smooth(run), pad - 0.1, right + 0.1))
        .filter((path) => path.length > 0)

      const tracks = paths.flatMap((path) => {
        const [x, y] = path[0] ?? [0, 0]
        // A value with nothing on either side is a short mark.
        const only = path.length === 1
        const track = fineTrack(
          only
            ? [
                [x - 5, y],
                [x + 5, y],
              ]
            : path,
        )
        return style.dash && !only ? dash(track, style.dash) : [track]
      })
      const options: Partial<WireOptions> = {
        weight,
        swell: 0,
        sag: 0,
        gap: 0,
        still: true,
        // Every dash would have a light of its own.
        ...(style.dash ? { glow: 0 } : {}),
      }
      moving.wires.length = Math.min(moving.wires.length, tracks.length)
      tracks.forEach((track, i) => {
        const known = moving.wires[i]
        const wire = known ?? new Wire(options)
        wire.track = track
        wire.options.strands = strands
        if (!known) {
          this.#show(wire, line)
          wire.jump()
          moving.wires.push(wire)
        }
      })
      this.#wires.push(...moving.wires)

      const tip = paths.at(-1)?.at(-1)
      // Only from the edge. From further in it would be drawn over days without a value.
      if (line.lead === undefined || !tip || tip[0] < right - 1) moving.lead = null
      else {
        if (!moving.lead) {
          moving.lead = new Wire({ strands: 1, weight, swell: 0, sag: 6, gap: 4, every: 24 })
          moving.lead.color = style.color
          moving.lead.show(line.signal)
          moving.lead.jump()
        }
        moving.lead.track = fineTrack(
          curve([right + 5, tip[1]], [right + leadRoom, pad + line.lead]),
        )
        this.#wires.push(moving.lead)
      }

      const area = line.area?.()
      if (area) {
        const floor = (this.#frame.floor ?? 1) * height
        const at = ([x, y]: Point) => `${(x - pad).toFixed(1)} ${(y - pad).toFixed(1)}`
        const shape = paths.map((path) => {
          const [first] = path[0] ?? [0]
          const [last] = path.at(-1) ?? [0]
          return `M${(first - pad).toFixed(1)} ${floor}L${path.map(at).join('L')}L${(last - pad).toFixed(1)} ${floor}Z`
        })
        area.style.clipPath = `path("${shape.join('') || 'M0 0'}")`
      }
    }
  }
}
