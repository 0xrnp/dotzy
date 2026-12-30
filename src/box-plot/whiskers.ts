import { Board } from '../engine/board'
import { makeTrack, type Track } from '../engine/geometry'
import { type Motion, type Tone, Wire } from '../engine/wire'

export interface Whisker {
  key: string
  /** Its place among the groups, from 0 to 1. */
  at: number
  /** Where it begins and ends along the axis of values, from 0 to 1. */
  from: number
  to: number
}

export interface WhiskersFrame {
  whiskers: readonly Whisker[]
  /** Values run from the left, and not from the bottom. */
  across: boolean
  color: Tone | undefined
}

/** Room around the plot, so that no strand is cut off. */
export const PAD = 6
/** The same time as `--dz-move-reflow`, which moves the boxes. */
const MOVE_SECONDS = 0.35

type Line = readonly [at: number, from: number, to: number]
interface Moving {
  whisker: Whisker
  start: Line
  wire: Wire
}

/** A wire for each whisker. */
export class Whiskers {
  readonly #board: Board
  /** The board holds this same array. */
  readonly #wires: Wire[] = []
  #all: Moving[] = []
  #across = false
  #width = 0
  #height = 0
  #t = 1

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      tracks: (width, height) => {
        this.#width = width - 2 * PAD
        this.#height = height - 2 * PAD
        return this.#place()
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

  update({ whiskers, across, color }: WhiskersFrame): void {
    const turned = across !== this.#across
    const old = new Map(
      turned ? [] : this.#all.map((one) => [one.whisker.key, { one, start: this.#at(one) }]),
    )
    this.#across = across
    this.#all = whiskers.map((whisker): Moving => {
      const known = old.get(whisker.key)
      const wire = known?.one.wire ?? new Wire({ strands: 2, weight: 1.6, swell: 0, still: true })
      wire.color = color
      if (!known) wire.show('lit')
      const start = known?.start ?? ([whisker.at, whisker.from, whisker.to] as const)
      return { whisker, start, wire }
    })
    this.#t = old.size > 0 ? 0 : 1
    this.#wires.splice(0, this.#wires.length, ...this.#all.map(({ wire }) => wire))
    this.#board.layout()
  }

  #at({ whisker, start }: Moving): Line {
    const t = 1 - (1 - this.#t) ** 5
    const between = (a: number, b: number) => a + (b - a) * t
    return [
      between(start[0], whisker.at),
      between(start[1], whisker.from),
      between(start[2], whisker.to),
    ]
  }

  #place(): Track[] {
    return this.#all.map((one) => {
      const [at, ...ends] = this.#at(one)
      const [first, last] = ends.map((share) =>
        this.#across
          ? ([PAD + share * this.#width, PAD + at * this.#height] as const)
          : ([PAD + at * this.#width, PAD + (1 - share) * this.#height] as const),
      )
      one.wire.track = makeTrack(first && last ? [first, last] : [])
      return one.wire.track
    })
  }
}
