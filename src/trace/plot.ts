import { Board } from '../engine/board'
import { makeTrack, type Point } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'
import type { Corner } from './spans'

export interface Bar {
  id: string
  /** Shares of the time. */
  from: number
  to: number
  row: number
  signal: Signal
}

export interface TraceFrame {
  /** The first row on the canvas. */
  first: number
  bars: readonly Bar[]
  /** The critical path, in the rows that are on the canvas. */
  path: readonly (readonly Corner[])[]
  /** Whether it goes from row to row. Where it would cross the names, it only lights the bars. */
  joined: boolean
  /** Height of a row, and where in it the wire runs, in pixels. */
  row: number
  middle: number
  color: Tone | undefined
}

/** Room left and right of the time, so that no dot is cut off. The style sheet knows it too. */
const PAD = 4
/** A span can be too short to see, but not too short to draw. */
const SHORTEST = 5
/** Seconds the light takes to run along the critical path the first time. */
const RUN = 1.4
const BAR: Partial<WireOptions> = { strands: 3, weight: 1.5, swell: 0.3, sag: 5, gap: 5, every: 60 }
const THREAD: Partial<WireOptions> = { ...BAR, strands: 1, weight: 1.75, every: 110 }

/** A piece of the critical path: one strand from row to row, and a lit part in every bar it uses. */
interface Way {
  corners: readonly Corner[]
  thread: Wire
  lights: Light[]
}

interface Light {
  wire: Wire
  /** The corner that it ends at. It begins at the one before. */
  corner: number
  /** Shares of the thread. It lights up when the light on the thread passes here. */
  from: number
  to: number
}

export const isDamage = (signal: Signal) =>
  signal === 'failed' || signal === 'down' || signal === 'strained'

/** Draws the spans that can be seen, and the way through them, on one canvas. */
export class TracePlot {
  readonly #board: Board
  readonly #seen: IntersectionObserver
  readonly #bars = new Map<string, Wire>()
  #ways: Way[] = []
  #wires: Wire[] = []
  #frame: TraceFrame | null = null
  /** It lights up when somebody can see it. */
  #lit = false

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: [],
      motion,
      tracks: (width) => {
        this.#place(width)
        return this.#wires.map(({ track }) => track ?? makeTrack([]))
      },
      onStep: () => this.#light(),
    })
    this.#seen = new IntersectionObserver((entries) => {
      if (this.#lit || !entries.at(-1)?.isIntersecting) return
      this.#lit = true
      for (const { thread } of this.#ways) {
        thread.rate = 1 / RUN
        thread.show('live', 1)
      }
      this.#board.wake()
    })
    this.#seen.observe(canvas)
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  show(frame: TraceFrame): void {
    this.#frame = frame
    const { bars, path, joined, color } = frame
    const ids = new Set(bars.map(({ id }) => id))
    for (const id of this.#bars.keys()) if (!ids.has(id)) this.#bars.delete(id)
    const quiet: Wire[] = []
    const damaged: Wire[] = []
    const hurt = new Set<number>()
    for (const { id, signal, row } of bars) {
      const known = this.#bars.get(id)
      const wire = known ?? new Wire(BAR)
      this.#bars.set(id, wire)
      wire.color = color
      wire.show(signal)
      // What is scrolled into view has been like this for long.
      if (!known) wire.jump()
      if (isDamage(signal)) hurt.add(row)
      ;(isDamage(signal) ? damaged : quiet).push(wire)
    }

    const lines = joined ? path : path.flatMap(stretches)
    this.#ways = lines.map((corners, i) => {
      const known = this.#ways[i]?.thread
      const thread = known ?? new Wire(THREAD)
      thread.color = color
      if (!known && this.#lit) {
        thread.show('live', 1)
        thread.jump()
      }
      const lights = corners.flatMap(([at, row], corner): Light[] => {
        const before = corners[corner - 1]
        if (before?.[1] !== row || before[0] === at || hurt.has(row)) return []
        const wire = new Wire(BAR)
        wire.color = color
        return [{ wire, corner, from: 0, to: 1 }]
      })
      return { corners, thread, lights }
    })
    this.#wires = [
      ...quiet,
      ...this.#ways.flatMap(({ lights }) => lights.map(({ wire }) => wire)),
      ...this.#ways.map(({ thread }) => thread),
      ...damaged,
    ]
    this.#board.update({ wires: this.#wires })
  }

  destroy(): void {
    this.#seen.disconnect()
    this.#board.destroy()
  }

  #place(width: number): void {
    if (!this.#frame) return
    const { bars, first, row, middle } = this.#frame
    const point = ([at, r]: Corner): Point => [
      PAD + at * (width - 2 * PAD),
      (r - first) * row + middle,
    ]
    for (const { id, from, to, row: r } of bars) {
      const [left, y] = point([from, r])
      const right = Math.min(width - PAD, Math.max(point([to, r])[0], left + SHORTEST))
      const track = makeTrack([
        [Math.min(left, right - SHORTEST), y],
        [right, y],
      ])
      const wire = this.#bars.get(id)
      if (wire) wire.track = track
    }
    for (const { corners, thread, lights } of this.#ways) {
      const points = corners.map(point)
      const track = makeTrack(points)
      thread.track = track
      const reached = [0]
      points.forEach((to, i) => {
        const from = points[i - 1]
        if (!from) return
        reached.push((reached[i - 1] ?? 0) + Math.hypot(to[0] - from[0], to[1] - from[1]))
      })
      for (const light of lights) {
        const ends = [light.corner - 1, light.corner]
        light.wire.track = makeTrack(ends.flatMap((i) => (points[i] ? [points[i]] : [])))
        const [from = 0, to = 1] = ends.map((i) => (reached[i] ?? 0) / (track.length || 1))
        Object.assign(light, { from, to })
      }
    }
    this.#light()
  }

  /** The bars light up together with the thread that runs through them. */
  #light(): boolean {
    for (const { thread, lights } of this.#ways) {
      for (const { wire, from, to } of lights) {
        const share = (thread.value.lit - from) / (to - from || 1)
        wire.jump({ lit: Math.min(1, Math.max(0, share)) })
      }
    }
    return false
  }
}

/** The parts of a line that stay in their row. */
const stretches = (line: readonly Corner[]): Corner[][] =>
  line.flatMap((corner, i) => {
    const before = line[i - 1]
    return before?.[1] === corner[1] && before[0] < corner[0] ? [[before, corner]] : []
  })
