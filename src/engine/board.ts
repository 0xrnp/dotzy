import { Changes, meet, reach } from './changes'
import { makeTrack, type Track } from './geometry'
import { forget, wake } from './loop'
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

/**
 * Pixels that every browser still draws. An iPhone shows nothing above the area, and Safari nothing
 * above the length. A larger drawing is a little less sharp instead of empty.
 */
const MOST_AREA = 16_777_216
const MOST_LENGTH = 16_384

export const sharpness = (width: number, height: number, ratio: number) =>
  Math.min(
    2,
    ratio || 1,
    MOST_LENGTH / Math.max(width, height),
    Math.sqrt(MOST_AREA / (width * height)),
  )

/**
 * Boards that have a new size to draw. To give a canvas its size makes the browser lay out the page
 * again for the next one that measures itself, so all of a page measure first and draw after that.
 */
const waiting = new Set<() => void>()
function soon(draw: () => void): void {
  if (waiting.size === 0)
    queueMicrotask(() => {
      const all = [...waiting]
      waiting.clear()
      for (const one of all)
        try {
          one()
        } catch (error) {
          // One drawing that fails must not take the others with it.
          reportError(error)
        }
    })
  waiting.add(draw)
}

/** Binds wires to a canvas and redraws it only when something changes. */
export class Board {
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #changes = new Changes()
  #options: BoardOptions
  #palette: Palette | null = null
  #paletteKey = ''
  /** Size and sharpness of the last layout. */
  #drawn = ''
  /** In CSS pixels, as last measured. */
  #width = 0
  #height = 0
  #visible = true

  constructor(canvas: HTMLCanvasElement, options: BoardOptions) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    this.#options = options
    this.#resize = new ResizeObserver(() => {
      if (this.#look() !== this.#drawn) this.layout()
    })
    this.#visibility = new IntersectionObserver(
      (entries) => {
        this.#visible = entries.at(-1)?.isIntersecting ?? true
        this.wake()
      },
      { rootMargin: '60px' },
    )
    try {
      // Also tells of a zoom or another screen, where the size in CSS stays the same.
      this.#resize.observe(canvas, { box: 'device-pixel-content-box' })
    } catch {
      this.#resize.observe(canvas)
    }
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

  #look(): string {
    return [this.#canvas.clientWidth, this.#canvas.clientHeight, devicePixelRatio].join()
  }

  layout(): void {
    const { clientWidth: width, clientHeight: height } = this.#canvas
    this.#width = width
    this.#height = height
    if (width === 0 || height === 0) return
    this.#drawn = [width, height, devicePixelRatio].join()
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
    soon(this.#fit)
    this.wake()
  }

  /** Resizing clears the canvas, so it draws at once instead of showing an empty frame. */
  readonly #fit = (): void => {
    if (this.#width === 0 || this.#height === 0) return
    const scale = sharpness(this.#width, this.#height, devicePixelRatio)
    this.#changes.forget()
    this.#canvas.width = Math.floor(this.#width * scale)
    this.#canvas.height = Math.floor(this.#height * scale)
    this.#paint()
  }

  wake(): void {
    wake(this)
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
    forget(this)
    waiting.delete(this.#fit)
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  #paint(): void {
    const ctx = this.#ctx
    const { width, height } = this.#canvas
    if (!ctx || this.#width === 0) return
    if (!this.#palette) this.#changes.forget()
    this.#palette ??= readPalette(this.#canvas)
    const palette = this.#palette
    const scale = width / this.#width
    const { wires, painter = stipple } = this.#options
    const areas = painter === stipple ? this.#changes.take(wires) : null
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    if (areas) {
      for (const area of areas) {
        // Whole pixels of the screen, or the edge of the area would show.
        const [left, top] = [Math.floor(area[0] * scale), Math.floor(area[1] * scale)]
        const size = [Math.ceil(area[2] * scale) - left, Math.ceil(area[3] * scale) - top] as const
        ctx.save()
        ctx.beginPath()
        ctx.rect(left, top, ...size)
        ctx.clip()
        ctx.clearRect(left, top, ...size)
        ctx.setTransform(scale, 0, 0, scale, 0, 0)
        for (const wire of wires) {
          const place = reach(wire)
          if (place && meet(place, area)) painter(ctx, wire, palette)
        }
        ctx.restore()
      }
      return
    }
    ctx.clearRect(0, 0, width, height)
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    for (const wire of wires) painter(ctx, wire, palette)
    ctx.globalAlpha = 1
  }
}
