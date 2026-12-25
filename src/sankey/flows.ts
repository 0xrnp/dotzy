import { Board } from '../engine/board'
import { makeTrack, type Track } from '../engine/geometry'
import { noise } from '../engine/painters/shared'
import { traffic } from '../engine/painters/stipple'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire } from '../engine/wire'
import { columnAt, pathOf, type SankeyModel } from './layout'

/** Room around the picture for light at its edge. */
export const PAD = 8
/** Pixels from one wire of a bundle to the next. */
const APART = 4
/** So many wires at the most, or a frame would take too long. Bundles are thinner then. */
const MOST = 420
/** The same time as `--dz-move-reflow`, which moves the names. */
const MOVE_SECONDS = 0.35
/** Strength of what does not move while nothing is pointed at. */
const RESTING = 0.45
/** All wires of a bundle look like this. */
const WIRE = {
  strands: 1,
  weight: 1.25,
  swell: 0,
  sag: 6,
  gap: 6,
  glow: 0,
  sparks: 0,
  still: true,
} as const
const NOWHERE: Track = { points: [], length: 0 }

export interface FlowsFrame {
  model: SankeyModel
  /** How each flow is drawn, by its key. */
  looks: ReadonlyMap<string, { signal: Signal; color: Tone | undefined }>
}

interface Bundle {
  stops: readonly { column: number; y: number }[]
  from: readonly { column: number; y: number }[]
  thick: number
  fromThick: number
  back: boolean
  wires: Wire[]
  /** What runs along each of the wires, on a canvas of its own. */
  runs: Wire[]
}

interface Bar {
  column: number
  top: number
  height: number
  from: { top: number; height: number }
  wire: Wire
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

const isBusy = (signal: Signal) => signal === 'live' || signal === 'busy'

/**
 * Draws every flow as a bundle of wires. How many there are says how much flows. The wires are drawn
 * when they change, and only what runs along them is drawn in every frame: with 300 flows that is
 * a small part of all dots.
 */
export class Flows {
  readonly #board: Board
  readonly #traffic: Board
  /** The boards hold these same arrays. */
  readonly #wires: Wire[] = []
  readonly #runs: Wire[] = []
  #paused = false
  #bundles = new Map<string, Bundle>()
  #bars = new Map<string, Bar>()
  #frame: FlowsFrame | null = null
  #lit: ReadonlySet<string> | null = null
  #width = 0
  #t = 1

  constructor(canvas: HTMLCanvasElement, above: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      tracks: (width) => {
        this.#width = width - 2 * PAD
        this.#place()
        return this.#wires.map((wire) => wire.track ?? NOWHERE)
      },
      onStep: (dt, now) => {
        if (this.#t === 1) return false
        this.#t = now === 'off' ? 1 : Math.min(1, this.#t + dt / MOVE_SECONDS)
        this.#place()
        this.#traffic.wake()
        return this.#t < 1
      },
    })
    this.#traffic = new Board(above, {
      wires: this.#runs,
      painter: traffic,
      motion,
      tracks: () => this.#runs.map((wire) => wire.track ?? NOWHERE),
    })
  }

  /** Paused, nothing runs, but what changes still moves there. */
  adapt(motion: Motion, revision: string, paused: boolean): void {
    this.#paused = paused
    this.#show()
    this.#board.update({ motion })
    this.#traffic.update({ motion: paused && motion === 'lively' ? 'calm' : motion })
    this.#board.refresh(revision)
    this.#traffic.refresh(revision)
  }

  destroy(): void {
    this.#board.destroy()
    this.#traffic.destroy()
  }

  update(frame: FlowsFrame): void {
    const first = this.#frame === null
    const { model } = frame
    this.#frame = frame
    const share = this.#share()
    const sum = model.flows.reduce((total, { thick }) => total + Math.max(1, thick / APART), 0)
    const apart = APART * Math.max(1, sum / MOST)

    const bundles = new Map<string, Bundle>()
    for (const { key, stops, thick, back } of model.flows) {
      const old = this.#bundles.get(key)
      // With other columns on its way it is another line, and does not bend from the old one.
      const same = old?.stops.length === stops.length
      const count = Math.max(1, Math.round(thick / apart))
      const wires = old?.wires.slice(0, count) ?? []
      // Spread, so that the marks of neighbours do not stand in step.
      const make = (i: number) => {
        const wire = new Wire(WIRE)
        wire.phase = noise(i * 5.3 + bundles.size * 17.9)
        return wire
      }
      while (wires.length < count) wires.push(make(wires.length))
      const busy = isBusy(frame.looks.get(key)?.signal ?? 'idle')
      const runs = busy ? (old?.runs.slice(0, count) ?? []) : []
      while (busy && runs.length < count) runs.push(make(runs.length))
      bundles.set(key, {
        stops,
        thick,
        back,
        wires,
        runs,
        from:
          old && same
            ? old.stops.map((stop, i) => ({
                ...stop,
                y: mix(old.from[i]?.y ?? stop.y, stop.y, share),
              }))
            : stops,
        fromThick: old ? mix(old.fromThick, old.thick, share) : thick,
      })
    }
    const bars = new Map<string, Bar>()
    for (const { id, column, top, height } of model.nodes) {
      const old = this.#bars.get(id)
      const wire =
        old?.wire ??
        new Wire({ strands: 3, weight: 1.5, swell: 0, glow: 0, sparks: 0, still: true })
      const from = old
        ? {
            top: mix(old.from.top, old.top, share),
            height: mix(old.from.height, old.height, share),
          }
        : { top, height }
      bars.set(id, { column, top, height, from, wire })
    }
    this.#bundles = bundles
    this.#bars = bars
    this.#wires.splice(
      0,
      this.#wires.length,
      ...[...bundles.values()].flatMap(({ wires }) => wires),
      ...[...bars.values()].map(({ wire }) => wire),
    )
    this.#runs.splice(0, this.#runs.length, ...[...bundles.values()].flatMap(({ runs }) => runs))
    this.#t = first ? 1 : 0
    this.#show()
    if (first) for (const wire of [...this.#wires, ...this.#runs]) wire.jump()
    this.#board.layout()
    this.#traffic.layout()
  }

  /** Lights some flows and nodes. `null` for none. */
  light(lit: ReadonlySet<string> | null): void {
    this.#lit = lit
    this.#show()
    this.#board.wake()
  }

  #share(): number {
    return 1 - (1 - this.#t) ** 5
  }

  #show(): void {
    const { looks } = this.#frame ?? {}
    for (const [key, { wires, runs }] of this.#bundles) {
      const { signal = 'idle', color } = looks?.get(key) ?? {}
      const lit = this.#lit?.has(key) ?? false
      for (const run of runs) {
        run.color = color
        run.show(signal)
        // Loading goes on in calm motion, but not when it is stopped.
        run.essential = signal === 'busy' && !this.#paused
      }
      for (const wire of wires) {
        wire.color = color
        // A gap in the middle would look like flows that end there.
        if (signal === 'failed') wire.show('down')
        else if (lit) {
          wire.show(signal === 'idle' ? 'lit' : signal, 1)
          if (isBusy(signal)) wire.set({ flow: 0 })
        } else if (isBusy(signal)) wire.show('idle')
        else if (signal === 'idle' && this.#lit === null) {
          // Lit, so that the picture stands out, but not as strong as what is pointed at.
          wire.show('idle', 1)
          wire.set({ bright: RESTING })
        } else wire.show(signal)
      }
    }
    for (const [id, { wire }] of this.#bars) {
      wire.color = 'ink'
      wire.show('lit', this.#lit === null || this.#lit.has(id) ? 1 : 0)
    }
  }

  #place(): void {
    const { model } = this.#frame ?? {}
    if (!model || this.#width <= 0) return
    const share = this.#share()
    const at = (column: number) => PAD + columnAt(column, model.columns, this.#width)
    for (const { stops, from, thick, fromThick, back, wires, runs } of this.#bundles.values()) {
      const now = stops.map(({ column, y }, i) => ({
        x: at(column),
        y: PAD + mix(from[i]?.y ?? y, y, share),
      }))
      const wide = mix(fromThick, thick, share)
      wires.forEach((wire, i) => {
        const path = pathOf(now, ((i + 0.5) / wires.length - 0.5) * wide)
        wire.track = makeTrack(back ? path.reverse() : path)
        const run = runs[i]
        if (run) run.track = wire.track
      })
    }
    for (const { column, top, height, from, wire } of this.#bars.values()) {
      const x = at(column)
      const y = PAD + mix(from.top, top, share)
      const tall = mix(from.height, height, share)
      wire.track = makeTrack([
        [x, y + 1],
        [x, y + Math.max(3, tall - 1)],
      ])
    }
  }
}
