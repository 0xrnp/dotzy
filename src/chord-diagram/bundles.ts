import { Board } from '../engine/board'
import { makeTrack, type Track } from '../engine/geometry'
import { noise } from '../engine/painters/shared'
import { type Motion, type Tone, Wire } from '../engine/wire'
import { type Arc, BAND, onRing, type Pair, type RingModel, strand } from './ring'

/** Pixels from one wire of a bundle to the next, where it is widest. */
const APART = 4
/** So many wires at the most. Bundles are thinner then. */
const MOST = 420
/** The same time as `--dz-move-reflow`, which moves the names. */
const MOVE_SECONDS = 0.35
/** Strength of the bundles while nothing is pointed at. */
const RESTING = 0.45
const STILL = { swell: 0, sag: 0, gap: 0, glow: 0, sparks: 0, still: true } as const
/** An arc is two wires beside each other, so that its dots fill a band. */
const ROWS = [BAND / 2 - 3.4, BAND / 2 + 3.4] as const
const NOWHERE: Track = { points: [], length: 0 }

export interface RingFrame {
  model: RingModel
  radius: number
  /** One for each arc. */
  colors: readonly (Tone | undefined)[]
}

type Ends = Pick<Pair, 'atA' | 'atB'>
type Span = Pick<Arc, 'start' | 'end'>
interface Moving<T> {
  from: T
  to: T
  color: Tone | undefined
  wires: Wire[]
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const mixSpan = (a: Span, b: Span, t: number): Span => ({
  start: mix(a.start, b.start, t),
  end: mix(a.end, b.end, t),
})
const mixEnds = (a: Ends, b: Ends, t: number): Ends => ({
  atA: [mix(a.atA[0], b.atA[0], t), mix(a.atA[1], b.atA[1], t)],
  atB: [mix(a.atB[0], b.atB[0], t), mix(a.atB[1], b.atB[1], t)],
})

/** Draws arcs of dots around a ring, and between them bundles of wires. */
export class Bundles {
  readonly #board: Board
  /** The board holds this same array. */
  readonly #wires: Wire[] = []
  #arcs = new Map<string, Moving<Span>>()
  #pairs = new Map<string, Moving<Ends>>()
  #radius = 0
  #lit: ReadonlySet<string> | null = null
  #size: readonly [number, number] = [0, 0]
  #t = 1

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

  update({ model, radius, colors }: RingFrame): void {
    const share = this.#share()
    const first = this.#arcs.size === 0
    const wideOf = ({ atA, atB }: Ends) => Math.max(atA[1] - atA[0], atB[1] - atB[0]) * radius
    const sum = model.pairs.reduce((all, pair) => all + Math.max(1, wideOf(pair) / APART), 0)
    const apart = APART * Math.max(1, sum / MOST)

    const arcs = new Map<string, Moving<Span>>()
    model.arcs.forEach((arc, i) => {
      const old = this.#arcs.get(arc.key)
      arcs.set(arc.key, {
        from: old ? mixSpan(old.from, old.to, share) : arc,
        to: arc,
        color: colors[i],
        wires: old?.wires ?? ROWS.map(() => new Wire({ ...STILL, strands: 3, weight: 1.5 })),
      })
    })
    const pairs = new Map<string, Moving<Ends>>()
    for (const pair of model.pairs) {
      const old = this.#pairs.get(pair.key)
      const count = Math.max(1, Math.round(wideOf(pair) / apart))
      const wires = old?.wires.slice(0, count) ?? []
      while (wires.length < count) {
        const wire = new Wire({ ...STILL, strands: 1, weight: 1.25 })
        wire.phase = noise(wires.length * 5.3 + pairs.size * 17.9)
        wires.push(wire)
      }
      pairs.set(pair.key, {
        from: old ? mixEnds(old.from, old.to, share) : pair,
        to: pair,
        // The side that more leaves from. It is the wider end as well.
        color: colors[pair.back > pair.there ? pair.b : pair.a],
        wires,
      })
    }
    this.#arcs = arcs
    this.#pairs = pairs
    this.#radius = radius
    this.#wires.splice(
      0,
      this.#wires.length,
      ...[...pairs.values(), ...arcs.values()].flatMap(({ wires }) => wires),
    )
    this.#t = first ? 1 : 0
    this.#show()
    if (first) for (const wire of this.#wires) wire.jump()
    this.#board.layout()
  }

  /** Lights some arcs and bundles, by their keys. `null` for none. */
  light(lit: ReadonlySet<string> | null): void {
    this.#lit = lit
    this.#show()
    this.#board.wake()
  }

  #share(): number {
    return 1 - (1 - this.#t) ** 5
  }

  #show(): void {
    const lit = this.#lit
    for (const [key, { color, wires }] of this.#pairs) {
      for (const wire of wires) {
        wire.color = color
        if (lit?.has(key)) wire.show('lit')
        else if (lit) wire.show('idle')
        else {
          wire.show('idle', 1)
          wire.set({ bright: RESTING })
        }
      }
    }
    for (const [key, { color, wires }] of this.#arcs) {
      for (const wire of wires) {
        wire.color = color ?? 'ink'
        wire.show('lit', !lit || lit.has(key) ? 1 : 0)
      }
    }
  }

  #place(): void {
    const [width, height] = this.#size
    const share = this.#share()
    const at = (path: readonly (readonly [number, number])[]) =>
      makeTrack(path.map(([x, y]) => [width / 2 + x, height / 2 + y] as const))
    for (const { from, to, wires } of this.#pairs.values()) {
      const now = mixEnds(from, to, share)
      wires.forEach((wire, i) => {
        wire.track = at(strand(now, (i + 0.5) / wires.length, this.#radius - 2))
      })
    }
    for (const { from, to, wires } of this.#arcs.values()) {
      const { start, end } = mixSpan(from, to, share)
      const steps = Math.max(2, Math.ceil((end - start) * 24))
      wires.forEach((wire, i) => {
        const radius = this.#radius + (ROWS[i] ?? 0)
        wire.track = at(
          Array.from({ length: steps + 1 }, (_, k) =>
            onRing(start + ((end - start) * k) / steps, radius),
          ),
        )
      })
    }
  }
}
