import { Board } from '../engine/board'
import { makeTrack, type Point } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire, type WireOptions } from '../engine/wire'

/** One wire, with its place on the whole sheet in pixels. */
export interface Line {
  id: string
  points: readonly Point[]
  signal: Signal
  value?: number | undefined
  color?: Tone | undefined
  look: 'bar' | 'group' | 'link' | 'early' | 'strong' | 'today'
}

export interface GanttFrame {
  lines: readonly Line[]
  /** Where the canvas stands on the sheet. */
  left: number
  top: number
  /** Time runs to the left. */
  mirrored: boolean
}

const BAR: Partial<WireOptions> = {
  strands: 3,
  weight: 1.6,
  swell: 0.25,
  sag: 4,
  gap: 5,
  every: 70,
}
const LINK: Partial<WireOptions> = { strands: 2, weight: 1.4, swell: 0, sag: 3, gap: 6, every: 90 }
const LOOKS: Record<Line['look'], Partial<WireOptions>> = {
  bar: BAR,
  group: { ...BAR, strands: 1, weight: 1.75 },
  link: LINK,
  // A date that does not fit is not work, so it does not sway.
  early: { ...LINK, strands: 1, weight: 1.6, still: true },
  strong: { ...LINK, strands: 3 },
  today: { ...LINK, strands: 1, weight: 1.6, glow: 0 },
}

/** Draws the bars and what they wait for, as far as they can be seen, on one canvas. */
export class GanttPlot {
  readonly #board: Board
  readonly #known = new Map<string, { wire: Wire; look: Line['look'] }>()
  #frame: GanttFrame | null = null

  constructor(canvas: HTMLCanvasElement, motion: Motion) {
    this.#board = new Board(canvas, {
      wires: [],
      motion,
      tracks: (width) => this.#tracks(width),
    })
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  show(frame: GanttFrame): void {
    this.#frame = frame
    const gone = new Set(this.#known.keys())
    const wires = frame.lines.map(({ id, look, signal, value, color }) => {
      gone.delete(id)
      const known = this.#known.get(id)
      const wire = known?.look === look ? known.wire : new Wire(LOOKS[look])
      this.#known.set(id, { wire, look })
      wire.color = color
      wire.show(signal, value)
      // What is scrolled into view has been like this for long.
      if (!known) wire.jump()
      return wire
    })
    for (const id of gone) this.#known.delete(id)
    this.#board.update({ wires })
  }

  destroy(): void {
    this.#board.destroy()
  }

  #tracks(width: number) {
    const { lines, left, top, mirrored } = this.#frame ?? { lines: [], left: 0, top: 0 }
    return lines.map(({ points }) =>
      makeTrack(points.map(([x, y]): Point => [mirrored ? width - (x - left) : x - left, y - top])),
    )
  }
}
