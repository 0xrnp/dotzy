import { Board } from '../engine/board'
import { makeTrack, type Point, type Track } from '../engine/geometry'
import { type Motion, Wire } from '../engine/wire'
import { curveDown } from '../picture/geometry'

export interface Lead {
  key: string
  /** Where it starts, under its name, and where it stands, both in pixels. */
  from: number
  to: number
}

/** Height of the bend between the names and the plot. */
export const BEND = 26
/** Room below the axis and beside the plot, so that no strand is cut off. */
export const PAD = 6
/** The same time as `--dw-move-reflow`, which moves the bars and the names. */
const MOVE_SECONDS = 0.35

interface Moving {
  lead: Lead
  start: readonly [number, number]
  wire: Wire
}

/** A wire for each percentile, from its name down to the axis. */
export class Leads {
  readonly #board: Board
  /** The board holds this same array. */
  readonly #wires: Wire[] = []
  #all: Moving[] = []
  #height = 0
  #t = 1

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      tracks: (_, height) => {
        this.#height = height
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

  update(leads: readonly Lead[]): void {
    const first = this.#all.length === 0
    const now = this.#all.map((one) => ({ ...one, start: this.#at(one) }))
    this.#all = leads.map((lead): Moving => {
      const old = now.find((one) => one.lead.key === lead.key)
      if (old) return { ...old, lead }
      const wire = new Wire({ strands: 2, weight: 1.6, swell: 0, still: true })
      wire.show('lit')
      return { lead, start: [lead.from, lead.to], wire }
    })
    this.#t = first ? 1 : 0
    this.#wires.splice(0, this.#wires.length, ...this.#all.map(({ wire }) => wire))
    this.#board.layout()
  }

  #at({ lead, start }: Moving): readonly [number, number] {
    const t = 1 - (1 - this.#t) ** 5
    return [start[0] + (lead.from - start[0]) * t, start[1] + (lead.to - start[1]) * t]
  }

  #place(): Track[] {
    const bottom = this.#height - PAD
    return this.#all.map((one) => {
      const [from, to] = this.#at(one)
      const path: Point[] = [...curveDown([PAD + from, 1], [PAD + to, BEND]), [PAD + to, bottom]]
      one.wire.track = makeTrack(path)
      return one.wire.track
    })
  }
}
