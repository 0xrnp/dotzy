import { Board } from '../engine/board'
import { makeTrack, type Point, type Track } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire } from '../engine/wire'

export interface Arc {
  key: string
  /** Shares of a turn, from the top, or of the width of a straight piece. */
  from: number
  to: number
  look: number
  signal: Signal
  color: Tone | undefined
}

/** Seven lanes of dots, one dot apart, make the ring. */
const LANES = 7
const APART = 3.7
export const THICKNESS = (LANES - 1) * APART
/** Room around the ring, for the part that comes forward. */
export const PAD = 9
/** Each part has lanes of its own, so that parts can be told apart without their colours. */
const LOOKS: readonly (readonly number[])[] = [
  [0, 1, 2, 3, 4, 5, 6],
  [0, 6],
  [0, 2, 4, 6],
  [2, 3, 4],
  [0, 1, 5, 6],
  [0, 3, 6],
  [3],
]
const FORWARD = 6
const BETWEEN = 7
const EVERY = 90
/** The same time as `--dz-move-reflow`. */
const MOVE_SECONDS = 0.35
const NOWHERE: Track = { points: [], length: 0 }

interface Part {
  arc: Arc
  start: readonly [number, number]
  /** How far it has come forward, from 0 to 1. */
  out: number
  speed: number
  wires: Wire[]
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** Draws parts of a whole as arcs of wire, and moves them when the parts change. */
export class Ring {
  readonly #board: Board
  /** The board holds this same array. */
  readonly #wires: Wire[] = []
  readonly #straight: boolean
  #motion: Motion
  #parts: Part[] = []
  #picked: string | null = null
  #size: readonly [number, number] = [0, 0]
  #t = 1
  #shown = false

  constructor(canvas: HTMLCanvasElement, motion: Motion, straight: boolean) {
    this.#motion = motion
    this.#straight = straight
    this.#board = new Board(canvas, {
      wires: this.#wires,
      motion,
      tracks: (width, height) => {
        this.#size = [width, height]
        this.#place()
        return this.#wires.map((wire) => wire.track ?? NOWHERE)
      },
      onStep: (dt, now) => this.#step(dt, now),
    })
  }

  adapt(motion: Motion, revision: string): void {
    this.#motion = motion
    this.#board.update({ motion })
    this.#board.refresh(revision)
  }

  destroy(): void {
    this.#board.destroy()
  }

  update(arcs: readonly Arc[]): void {
    const first = !this.#shown
    this.#shown = true
    this.#parts = arcs.map((arc): Part => {
      const old = this.#parts.find((part) => part.arc.key === arc.key)
      const same = old?.arc.look === arc.look
      return {
        arc,
        start: old ? this.#reach(old) : [arc.from, arc.from],
        out: old?.out ?? 0,
        speed: old?.speed ?? 0,
        wires: old && same ? old.wires : this.#lanes(arc),
      }
    })
    this.#t = first || this.#motion === 'off' ? 1 : 0
    this.#wires.splice(0, this.#wires.length, ...this.#parts.flatMap(({ wires }) => wires))
    this.#show()
    if (first) for (const wire of this.#wires) wire.jump()
    this.#board.layout()
  }

  /** Brings one part forward and takes the light off the others. `null` lights them all again. */
  pick(key: string | null): void {
    if (key === this.#picked) return
    this.#picked = key
    this.#show()
    this.#board.wake()
  }

  #lanes({ look }: Arc): Wire[] {
    const lanes = LOOKS[look % LOOKS.length] ?? []
    return lanes.map(
      (lane) =>
        new Wire({
          strands: 1,
          swell: 0,
          gap: 0,
          still: true,
          sparks: 0,
          // One light runs along the ring, not seven beside each other.
          glow: lane === 3 || (lanes.length === 2 && lane === 0) ? 14 : 0,
        }),
    )
  }

  #show(): void {
    for (const { arc, wires } of this.#parts) {
      const { signal, color, key } = arc
      for (const wire of wires) {
        wire.color = color
        if (signal === 'busy') wire.show('busy')
        // Not broken in two, because a gap would look like a smaller share.
        else if (signal === 'failed') wire.show('down')
        else if (this.#picked === key) wire.show(signal === 'idle' ? 'lit' : signal, 1)
        else if (this.#picked !== null) wire.show('idle')
        // Fully lit, so that the ring stands out. What is live is not, or its traffic could not be seen.
        else wire.show(signal, signal === 'live' ? undefined : 1)
      }
    }
  }

  #reach({ arc, start }: Part): readonly [number, number] {
    const t = 1 - (1 - this.#t) ** 5
    return [mix(start[0], arc.from, t), mix(start[1], arc.to, t)]
  }

  #step(dt: number, motion: Motion): boolean {
    let moving = false
    // A lane near the middle is shorter, but its traffic keeps up with the lane beside it.
    for (const { wires } of this.#parts) {
      for (const wire of wires) wire.phase = wires[0]?.phase ?? 0
    }
    if (this.#t < 1) {
      this.#t = motion === 'off' ? 1 : Math.min(1, this.#t + dt / MOVE_SECONDS)
      moving = true
    }
    for (const part of this.#parts) {
      const target = part.arc.key === this.#picked ? 1 : 0
      if (part.out === target && part.speed === 0) continue
      moving = true
      if (motion === 'off') {
        part.out = target
        part.speed = 0
        continue
      }
      // A spring that passes its place a little, as `--dz-move-spring` does.
      const steps = Math.ceil(dt / 0.008)
      for (let i = 0; i < steps; i++) {
        part.speed += ((target - part.out) * 520 - part.speed * 26) * (dt / steps)
        part.out += part.speed * (dt / steps)
      }
      if (Math.abs(target - part.out) < 0.01 && Math.abs(part.speed) < 0.1) {
        part.out = target
        part.speed = 0
      }
    }
    if (moving) this.#place()
    return moving
  }

  #place(): void {
    const [width, height] = this.#size
    if (width <= 0) return
    const radius = Math.min(width, height) / 2 - PAD
    for (const part of this.#parts) {
      const [from, to] = this.#reach(part)
      const lanes = LOOKS[part.arc.look % LOOKS.length] ?? []
      part.wires.forEach((wire, i) => {
        const lane = lanes[i] ?? 0
        if (this.#straight) {
          const y = height / 2 + (lane - (LANES - 1) / 2) * APART
          wire.track = makeTrack([
            [1, y],
            [width - 1, y],
          ])
          return
        }
        const far = radius - lane * APART + part.out * FORWARD
        const turn = Math.PI * 2 * (radius - THICKNESS / 2)
        // A gap on both sides, but never so wide that a small part is gone.
        const gap = to - from > 0.999 ? 0 : Math.min(BETWEEN / turn, (to - from) * 0.4) / 2
        wire.track = this.#arc(from + gap, to - gap, far)
        wire.options.every = (EVERY * wire.track.length) / (part.wires[0]?.track?.length || 1)
      })
    }
  }

  #arc(from: number, to: number, radius: number): Track {
    const [width, height] = this.#size
    const steps = Math.max(1, Math.ceil(((to - from) * Math.PI * 2 * radius) / 4))
    const path = Array.from({ length: steps + 1 }, (_, i): Point => {
      const angle = (mix(from, to, i / steps) - 0.25) * Math.PI * 2
      return [width / 2 + Math.cos(angle) * radius, height / 2 + Math.sin(angle) * radius]
    })
    return makeTrack(path)
  }
}
