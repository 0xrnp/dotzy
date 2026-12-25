import type { Palette } from '../engine/palette'
import type { Tone } from '../engine/wire'
import type { Paper } from './shape'

/** The most pixels to draw. A larger box is drawn less finely, or phones would be late. */
const MOST_PIXELS = 4_000_000

/** Pixels of the screen for each CSS pixel, in a box of this size. */
export function sharpnessOf({ clientWidth, clientHeight }: HTMLElement): number {
  const area = Math.max(1, clientWidth * clientHeight)
  return Math.min(2, devicePixelRatio || 1, Math.sqrt(MOST_PIXELS / area))
}

/** What a shape has to know of the page that it is read for. */
export function paperOf(box: HTMLElement, palette: Palette): Omit<Paper, 'gap'> {
  const parts = (tone: Tone) => palette.solid(tone).match(/\d+/g)?.map(Number) ?? []
  const light = (tone: Tone) => {
    const [red = 0, green = 0, blue = 0] = parts(tone)
    return red * 0.2126 + green * 0.7152 + blue * 0.0722
  }
  const style = getComputedStyle(box)
  return {
    width: box.clientWidth,
    height: box.clientHeight,
    density: sharpnessOf(box),
    font: {
      family: style.fontFamily,
      weight: style.fontWeight,
      style: style.fontStyle,
      rtl: style.direction === 'rtl',
    },
    paint: (tone) => {
      const [red = 0, green = 0, blue = 0] = parts(tone)
      return red | (green << 8) | (blue << 16)
    },
    onDark: (tone) => light(tone) >= light('ground'),
    ground: palette.solid('ground'),
  }
}

/** A canvas for thousands of round dots that are anywhere, and not in a grid as on a `DotBoard`. */
export class Sheet {
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  #density = 1
  #image: ImageData | null = null
  #pixels = new Uint32Array(0)
  /** What the last frame drew on, in pixels of the canvas. */
  #old = { left: 0, top: 0, right: 0, bottom: 0 }
  #now = { left: 0, top: 0, right: 0, bottom: 0 }

  constructor(canvas: HTMLCanvasElement) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
  }

  /** False in a browser that gives no canvas. */
  get draws(): boolean {
    return this.#ctx !== null
  }

  fit(width: number, height: number, density: number): void {
    const across = Math.max(1, Math.round(width * density))
    const down = Math.max(1, Math.round(height * density))
    this.#density = density
    if (this.#image?.width === across && this.#image.height === down) return
    this.#canvas.width = across
    this.#canvas.height = down
    this.#image = this.#ctx?.createImageData(across, down) ?? null
    this.#pixels = this.#image ? new Uint32Array(this.#image.data.buffer) : new Uint32Array(0)
    this.#old = { left: 0, top: 0, right: 0, bottom: 0 }
  }

  /** Begins a new frame, on an empty sheet. */
  clear(): void {
    const { left, top, right, bottom } = this.#old
    const width = this.#image?.width ?? 0
    for (let y = top; y < bottom; y++) this.#pixels.fill(0, y * width + left, y * width + right)
    this.#now = { left: width, top: this.#image?.height ?? 0, right: 0, bottom: 0 }
  }

  /** Draws one dot. Called for every dot in every frame, so it gets numbers and no objects. */
  dot(
    atX: number,
    atY: number,
    size: number,
    strength: number,
    red: number,
    green: number,
    blue: number,
  ): void {
    const image = this.#image
    if (!image) return
    const { width, height } = image
    const pixels = this.#pixels
    const x = atX * this.#density
    const y = atY * this.#density
    const radius = size * this.#density
    const reach = radius + 0.5
    const x0 = Math.max(0, Math.floor(x - reach))
    const x1 = Math.min(width, Math.ceil(x + reach))
    const y0 = Math.max(0, Math.floor(y - reach))
    const y1 = Math.min(height, Math.ceil(y + reach))
    if (x0 >= x1 || y0 >= y1 || radius <= 0) return
    const now = this.#now
    if (x0 < now.left) now.left = x0
    if (x1 > now.right) now.right = x1
    if (y0 < now.top) now.top = y0
    if (y1 > now.bottom) now.bottom = y1
    const color = (red & 255) | ((green & 255) << 8) | ((blue & 255) << 16)
    // A dot smaller than a pixel is a fainter pixel.
    const full = 255 * strength * Math.min(1, radius * 2)
    const inside = radius > 0.5 ? (radius - 0.5) * (radius - 0.5) : 0
    const outside = reach * reach
    for (let py = y0; py < y1; py++) {
      const dy = py + 0.5 - y
      for (let px = x0; px < x1; px++) {
        const dx = px + 0.5 - x
        const far = dx * dx + dy * dy
        if (far >= outside) continue
        const alpha = (far <= inside ? full : full * (reach - Math.sqrt(far))) | 0
        const at = py * width + px
        // The stronger one wins, so two dots in one place look like one.
        if (alpha > (pixels[at] ?? 0) >>> 24) pixels[at] = (alpha << 24) | color
      }
    }
  }

  /** Shows the frame. Only what is different from the last one goes to the screen. */
  show(): void {
    const { left, top, right, bottom } = this.#now
    const drawn = right > left
    const old = this.#old
    const had = old.right > old.left
    this.#old = drawn ? this.#now : { left: 0, top: 0, right: 0, bottom: 0 }
    if (!this.#image || !(drawn || had)) return
    const x = drawn && had ? Math.min(left, old.left) : drawn ? left : old.left
    const y = drawn && had ? Math.min(top, old.top) : drawn ? top : old.top
    const wide = Math.max(right, old.right) - x
    const tall = Math.max(bottom, old.bottom) - y
    this.#ctx?.putImageData(this.#image, 0, 0, x, y, wide, tall)
  }
}
