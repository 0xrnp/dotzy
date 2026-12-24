import { Board } from '../engine/board'
import { makeTrack, type Point } from '../engine/geometry'
import type { Signal } from '../engine/signal'
import { type Motion, type Tone, Wire } from '../engine/wire'
import { findRuns, type Run } from './runs'

/** Rows across the height of the text. */
const ROWS = 24
/** Pixels a second the letters light up at, from the left. */
const SWEEP = 900
const REACH = 90
const PUSH = 26

interface Strand {
  wire: Wire
  run: Run
  shown: boolean
}

/** Draws text as rows of wires, and bends them around the pointer. */
export class TextStage {
  readonly #canvas: HTMLCanvasElement
  readonly #board: Board
  #strands: Strand[] = []
  #signal: Signal
  #color: Tone | undefined
  #written: { lines: readonly string[]; room: number; font: string } | null = null
  #swept = 0
  #right = 0
  #pointer: Point | null = null
  #at: Point = [0, 0]
  #strength = 0
  #bent = false

  constructor(canvas: HTMLCanvasElement, motion: Motion, signal: Signal, color?: Tone) {
    this.#canvas = canvas
    this.#signal = signal
    this.#color = color
    this.#board = new Board(canvas, {
      wires: [],
      motion,
      tracks: () => this.#tracks(),
      onStep: (dt, now) => this.#step(dt, now),
    })
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
    // A theme may bring a font of its own.
    const { lines, room, font } = this.#written ?? {}
    if (lines && room && font !== this.#font()) this.write(lines, room)
  }

  signal(signal: Signal, color: Tone | undefined): void {
    this.#signal = signal
    this.#color = color
    for (const { wire, shown } of this.#strands) {
      wire.color = color
      if (shown) wire.show(signal)
    }
    this.#board.wake()
  }

  point(at: Point | null): void {
    if (at && this.#strength < 0.02) this.#at = at
    this.#pointer = at
    this.#board.wake()
  }

  /** Lays the text out in the canvas's own font. It shrinks to fit `room` and never wraps by itself. */
  write(lines: readonly string[], room: number): void {
    const style = getComputedStyle(this.#canvas)
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!pen || room === 0) return
    this.#written = { lines, room, font: this.#font() }
    const font = (size: number) => `${style.fontWeight} ${size}px ${style.fontFamily}`
    const asked = Number.parseFloat(style.fontSize)
    pen.font = font(asked)
    const widest = Math.max(1, ...lines.map((line) => pen.measureText(line).width))
    const size = Math.min(asked, (asked * (room - 2)) / widest)
    const lineHeight = size * 1.05
    const width = Math.ceil(Math.min(room, (widest * size) / asked + 2))
    const height = Math.ceil(lineHeight * lines.length + size * 0.15)

    pen.canvas.width = width
    pen.canvas.height = height
    pen.font = font(size)
    pen.textBaseline = 'alphabetic'
    lines.forEach((line, i) => {
      pen.fillText(line, 0, lineHeight * i + size * 0.88)
    })
    const { data } = pen.getImageData(0, 0, width, height)
    const alpha = new Uint8Array(width * height)
    for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3] ?? 0

    const gap = Math.max(3, size / ROWS)
    const weight = Math.max(1.5, gap * 0.42)
    this.#strands = findRuns(alpha, width, height, gap).map((run) => ({
      run,
      shown: false,
      wire: new Wire({ strands: 1, weight, swell: 0, glow: 0, sparks: 0, sag: gap, gap: gap / 2 }),
    }))
    for (const { wire } of this.#strands) wire.color = this.#color
    this.#swept = 0
    this.#right = width
    this.#canvas.style.width = `${width}px`
    this.#canvas.style.height = `${height}px`
    this.#board.update({ wires: this.#strands.map(({ wire }) => wire) })
  }

  destroy(): void {
    this.#board.destroy()
  }

  #font(): string {
    const { fontWeight, fontSize, fontFamily } = getComputedStyle(this.#canvas)
    return `${fontWeight} ${fontSize} ${fontFamily}`
  }

  #tracks() {
    const [px, py] = this.#at
    const push = this.#strength * PUSH
    return this.#strands.map(({ run: { y, from, to } }) => {
      const near = push > 0.05 && Math.abs(y - py) < REACH && from < px + REACH && to > px - REACH
      if (!near) {
        return makeTrack([
          [from, y],
          [to, y],
        ])
      }
      const steps = Math.max(1, Math.ceil((to - from) / 5))
      return makeTrack(
        Array.from({ length: steps + 1 }, (_, i): Point => {
          const x = from + ((to - from) * i) / steps
          const dx = x - px
          const dy = y - py
          const far = Math.hypot(dx, dy) || 1
          const share = Math.max(0, 1 - far / REACH) ** 2 * push
          return [x + (dx / far) * share, y + (dy / far) * share]
        }),
      )
    })
  }

  #step(dt: number, motion: Motion): boolean {
    const off = motion === 'off'
    let busy = false
    if (this.#swept < this.#right) {
      this.#swept = off ? this.#right : this.#swept + SWEEP * dt
      for (const strand of this.#strands) {
        if (strand.shown || strand.run.from > this.#swept) continue
        strand.shown = true
        strand.wire.show(this.#signal)
        if (off) strand.wire.jump()
      }
      busy = true
    }

    const wanted = this.#pointer && !off ? 1 : 0
    const ease = off ? 1 : 1 - Math.exp(-dt * 10)
    this.#strength += (wanted - this.#strength) * ease
    if (Math.abs(wanted - this.#strength) < 0.01) this.#strength = wanted
    if (this.#pointer) {
      const [x, y] = this.#at
      const [tx, ty] = this.#pointer
      this.#at = [x + (tx - x) * ease, y + (ty - y) * ease]
      busy ||= Math.hypot(tx - x, ty - y) > 0.3
    }
    busy ||= this.#strength !== wanted
    // One more pass after the last bend, so the rows end up straight.
    if (this.#strength > 0 || this.#bent) {
      this.#tracks().forEach((track, i) => {
        const strand = this.#strands[i]
        if (strand) strand.wire.track = track
      })
      this.#bent = this.#strength > 0
    }
    return busy
  }
}
