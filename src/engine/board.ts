import { makeTrack, type Track } from './geometry'
import type { Painter } from './painters/shared'
import { stipple } from './painters/stipple'
import { type Palette, readPalette } from './palette'
import type { Motion, Wire } from './wire'

export interface BoardOptions {
  wires: readonly Wire[]
  /** Dots, unless you draw it yourself. */
  painter?: Painter | undefined
  motion: Motion
  /** One track per wire, for a canvas of this size. Defaults to a straight line. */
  tracks?: ((width: number, height: number) => readonly Track[]) | undefined
  /**
   * Runs after the wires have stepped and before they are drawn, to move their tracks.
   * Returns true while it needs more frames.
   */
  onStep?: ((dt: number, motion: Motion) => boolean) | undefined
}

const awake = new Set<Board>()
let request = 0
let last = 0

/** One loop for every board. It stops by itself when nothing is moving. */
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  for (const board of awake) if (!board.step(dt)) awake.delete(board)
  request = awake.size > 0 ? requestAnimationFrame(frame) : 0
}

/** Binds wires to a canvas and redraws it only when something changes. */
export class Board {
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  #options: BoardOptions
  #palette: Palette | null = null
  #paletteKey = ''
  #visible = true

  constructor(canvas: HTMLCanvasElement, options: BoardOptions) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    this.#options = options
    this.#resize = new ResizeObserver(() => this.layout())
    this.#visibility = new IntersectionObserver(
      (entries) => {
        this.#visible = entries.at(-1)?.isIntersecting ?? true
        this.wake()
      },
      { rootMargin: '60px' },
    )
    this.#resize.observe(canvas)
    this.#visibility.observe(canvas)
    this.layout()
  }

  update(options: Partial<BoardOptions>): void {
    this.#options = { ...this.#options, ...options }
    this.layout()
  }

  /** Reads the colours again when `key` differs from the last one, for example after a theme change. */
  refresh(key: string): void {
    if (key === this.#paletteKey) return
    this.#paletteKey = key
    this.#palette = null
    this.wake()
  }

  layout(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas
    if (width === 0 || height === 0) return
    const scale = Math.min(2, devicePixelRatio || 1)
    this.#canvas.width = Math.round(width * scale)
    this.#canvas.height = Math.round(height * scale)
    const tracks = this.#options.tracks?.(width, height)
    this.#options.wires.forEach((wire, i) => {
      // Half a lit dot, so that the first and the last one stand on the edges.
      const edge = wire.options.weight * 0.64
      wire.track =
        tracks?.[i] ??
        makeTrack([
          [edge, height / 2],
          [width - edge, height / 2],
        ])
    })
    // Resizing clears the canvas, so draw now instead of showing an empty frame.
    this.#paint()
    this.wake()
  }

  wake(): void {
    awake.add(this)
    if (request === 0) {
      last = performance.now()
      request = requestAnimationFrame(frame)
    }
  }

  /** Returns true while more frames are needed. */
  step(dt: number): boolean {
    const { wires, motion, onStep } = this.#options
    let moving = false
    for (const wire of wires) {
      // Out of sight, a wire skips to its result. One with a rate is measuring something, such as
      // time left, so it keeps going.
      moving = wire.step(dt, this.#visible || wire.rate > 0 ? motion : 'off') || moving
    }
    moving = onStep?.(dt, this.#visible ? motion : 'off') || moving
    if (this.#visible) this.#paint()
    // A loop nobody sees is a waste, and `wake` starts it again.
    return moving && (this.#visible || wires.some((wire) => wire.rate > 0 && wire.running))
  }

  destroy(): void {
    awake.delete(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  #paint(): void {
    const ctx = this.#ctx
    const { width, height, clientWidth } = this.#canvas
    if (!ctx || clientWidth === 0) return
    this.#palette ??= readPalette(this.#canvas)
    const scale = width / clientWidth
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    const { wires, painter = stipple } = this.#options
    for (const wire of wires) painter(ctx, wire, this.#palette)
    ctx.globalAlpha = 1
  }
}
