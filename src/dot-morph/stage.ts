import { forget, wake } from '../engine/loop'
import { type Palette, readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { type DotMorphShape, gapFor, labelOf, type Paper, readShape } from './shape'
import { type Cloud, type Spot, Swarm } from './swarm'

/** Seconds between the first dot that leaves and the last. */
const WAVE = 0.65
/** The same for a shape that only changed a little, such as a chart with newer numbers. */
const RIPPLE = 0.12
/** The most pixels to draw. A larger box is drawn less finely, or phones would be late. */
const MOST_PIXELS = 4_000_000

export interface Scene {
  shape: DotMorphShape
  /** Changes when another shape is shown, and not when the same one is a new object. */
  key: string
  color: Tone | 'own'
  gap: number | undefined
}

/** What the page around it wants to know. */
interface Listeners {
  /** The dots can be seen now, and the text under them is no longer needed. */
  onDrawn: () => void
  onSeen: (seen: boolean) => void
}

const NONE: Cloud = {
  x: new Float32Array(0),
  y: new Float32Array(0),
  radius: new Float32Array(0),
  color: new Uint32Array(0),
}

const same = (a: Cloud, b: Cloud) =>
  (['x', 'y', 'radius', 'color'] as const).every(
    (part) => a[part].length === b[part].length && a[part].every((n, i) => n === b[part][i]),
  )

/** The same number of dots, small and spread over the whole box, before they gather. */
function field(cloud: Cloud, { width, height, gap }: Paper): Cloud {
  const count = cloud.x.length
  const columns = Math.max(1, Math.round(Math.sqrt((count * width) / height)))
  const rows = Math.max(1, Math.ceil(count / columns))
  return {
    x: cloud.x.map((_, i) => (((i % columns) + 0.5) / columns) * width),
    y: cloud.y.map((_, i) => ((Math.floor(i / columns) + 0.5) / rows) * height),
    radius: new Float32Array(count).fill(gap * 0.13),
    color: cloud.color,
  }
}

/** Reads shapes, moves the dots and draws them. */
export class MorphStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #swarm = new Swarm()
  readonly #images = new Map<string, HTMLImageElement>()
  readonly #failed = new Set<string>()
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #listeners: Listeners
  readonly #fonts = () => {
    if (this.#scene && 'text' in this.#scene.shape) this.#read('ripple')
  }
  #motion: Motion
  #scene: Scene | null = null
  #cloud: Cloud = NONE
  #paper: Paper | null = null
  #palette: Palette | null = null
  #revision = ''
  #visible = true
  /** The dots are there already, or gather once they are seen. */
  #start: 'there' | 'waiting' | 'done'
  #frames = 0
  #density = 0
  #image: ImageData | null = null
  #pixels = new Uint32Array(0)
  /** What the last frame drew on, in pixels of the canvas. */
  #dirty = [0, 0, 0, 0] as [left: number, top: number, right: number, bottom: number]
  #gone = false

  constructor(
    box: HTMLElement,
    canvas: HTMLCanvasElement,
    { motion, wasThere, ...listeners }: { motion: Motion; wasThere: boolean } & Listeners,
  ) {
    this.#box = box
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    this.#motion = motion
    this.#listeners = listeners
    this.#start = wasThere ? 'there' : 'waiting'
    this.#resize = new ResizeObserver(() => {
      const { clientWidth, clientHeight } = this.#box
      const { width, height } = this.#paper ?? {}
      const zoomed = this.#density !== this.#sharpness()
      if (clientWidth !== width || clientHeight !== height || zoomed) this.#read('place')
    })
    try {
      // Also tells of a zoom or another screen, where the size in CSS stays the same.
      this.#resize.observe(canvas, { box: 'device-pixel-content-box' })
    } catch {
      this.#resize.observe(canvas)
    }
    this.#visibility = new IntersectionObserver(
      (entries) => {
        this.#visible = entries.at(-1)?.isIntersecting ?? true
        listeners.onSeen(this.#visible)
        this.wake()
      },
      { rootMargin: '40px' },
    )
    this.#visibility.observe(canvas)
    document.fonts?.addEventListener('loadingdone', this.#fonts)
  }

  /** False in a browser that gives no canvas. */
  get draws(): boolean {
    return this.#ctx !== null
  }

  show(scene: Scene): void {
    const before = this.#scene
    this.#scene = scene
    if (!before) this.#read('place')
    else if (before.key !== scene.key || before.color !== scene.color) this.#read('fly')
    else if (before.gap !== scene.gap) this.#read('ripple')
    else if ('points' in scene.shape && 'points' in before.shape) {
      if (scene.shape.points !== before.shape.points) this.#read('ripple')
    }
  }

  /** Gets a picture that will be needed soon. */
  prepare(shape: DotMorphShape | undefined): void {
    if (shape && 'src' in shape) this.#load(shape)
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    if (motion === 'off') {
      this.#swarm.point(null)
      if (this.#start === 'waiting' && this.#cloud !== NONE) this.#swarm.place(this.#cloud)
      if (this.#cloud !== NONE) this.#start = 'done'
      this.#swarm.settle()
      this.#paint()
    }
    this.wake()
  }

  /** Reads the colours again, for example after a theme change. */
  refresh(revision: string): void {
    if (revision === this.#revision) return
    this.#revision = revision
    this.#palette = null
    if (this.#scene) this.#read('recolor')
  }

  point(at: { x: number; y: number } | null): void {
    if (this.#motion === 'off') return
    this.#swarm.point(at ? this.#inside(at) : null)
    this.wake()
  }

  press(at: { x: number; y: number }): void {
    const { width, height } = this.#paper ?? { width: 0, height: 0 }
    if (this.#motion === 'off' || width === 0) return
    const spot = this.#inside(at)
    const far = Math.hypot(Math.max(spot.x, width - spot.x), Math.max(spot.y, height - spot.y))
    this.#swarm.ring(spot, far)
    this.wake()
  }

  wake(): void {
    if (!this.#gone) wake(this)
  }

  step(dt: number): boolean {
    if (this.#start === 'waiting' && this.#cloud !== NONE) {
      // The browser says only after the first frame whether the box is in sight.
      if (!this.#visible || ++this.#frames < 4) return this.#visible
      this.#start = 'done'
      if (this.#motion === 'calm') this.#swarm.fade(this.#cloud)
      else this.#swarm.fly(this.#cloud, WAVE)
    }
    if (!this.#visible) {
      // Out of sight everything is at once where it goes, and nothing is drawn.
      this.#swarm.settle()
      return false
    }
    const more = this.#swarm.step(dt)
    this.#paint()
    return more
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
    document.fonts?.removeEventListener('loadingdone', this.#fonts)
    this.#images.clear()
  }

  #inside({ x, y }: { x: number; y: number }): Spot {
    const { left, top, width, height } = this.#canvas.getBoundingClientRect()
    const { clientWidth, clientHeight } = this.#canvas
    // The page can show it larger or smaller than it is.
    return {
      x: ((x - left) * clientWidth) / (width || 1),
      y: ((y - top) * clientHeight) / (height || 1),
    }
  }

  #sharpness(): number {
    const { clientWidth, clientHeight } = this.#box
    const area = Math.max(1, clientWidth * clientHeight)
    return Math.min(2, devicePixelRatio || 1, Math.sqrt(MOST_PIXELS / area))
  }

  #measure(gap: number | undefined): Paper | null {
    const { clientWidth: width, clientHeight: height } = this.#box
    if (width === 0 || height === 0) return null
    const density = this.#sharpness()
    if (density !== this.#density || this.#paper?.width !== width || this.#paper.height !== height)
      this.#fit(width, height, density)
    this.#palette ??= readPalette(this.#canvas)
    const palette = this.#palette
    const parts = (tone: Tone) => palette.solid(tone).match(/\d+/g)?.map(Number) ?? []
    const paint = (tone: Tone) => {
      const [red = 0, green = 0, blue = 0] = parts(tone)
      return red | (green << 8) | (blue << 16)
    }
    const light = (tone: Tone) => {
      const [red = 0, green = 0, blue = 0] = parts(tone)
      return red * 0.2126 + green * 0.7152 + blue * 0.0722
    }
    const style = getComputedStyle(this.#box)
    this.#swarm.reach = Math.min(110, Math.max(44, Math.min(width, height) * 0.3))
    return {
      width,
      height,
      density,
      gap: gapFor(width, gap, density),
      font: {
        family: style.fontFamily,
        weight: style.fontWeight,
        style: style.fontStyle,
        rtl: style.direction === 'rtl',
      },
      paint,
      onDark: (tone) => light(tone) >= light('ground'),
      ground: palette.solid('ground'),
    }
  }

  #fit(width: number, height: number, density: number): void {
    this.#density = density
    const across = Math.max(1, Math.round(width * density))
    const down = Math.max(1, Math.round(height * density))
    this.#canvas.width = across
    this.#canvas.height = down
    this.#image = this.#ctx?.createImageData(across, down) ?? null
    this.#pixels = this.#image ? new Uint32Array(this.#image.data.buffer) : new Uint32Array(0)
    this.#dirty = [0, 0, 0, 0]
  }

  #load(shape: Extract<DotMorphShape, { src: string }>): HTMLImageElement | null {
    const known = this.#images.get(shape.src)
    if (known) return known.complete ? known : null
    const image = new Image()
    if (shape.crossOrigin) image.crossOrigin = shape.crossOrigin
    this.#images.set(shape.src, image)
    const wanted = () => {
      const now = this.#scene?.shape
      return !this.#gone && now !== undefined && 'src' in now && now.src === shape.src
    }
    image.onload = () => {
      if (wanted()) this.#read('fly')
    }
    image.onerror = () => {
      this.#fails(shape.src, 'did not come')
      if (wanted()) this.#read('fly')
    }
    image.src = shape.src
    return null
  }

  #fails(src: string, why: string): void {
    if (this.#failed.has(src)) return
    this.#failed.add(src)
    if (inDevelopment())
      console.warn(`DotMorph: the picture ${src} ${why}, so its label is shown instead.`)
  }

  /** The dots of a shape, or `null` while its picture is on the way. */
  #dotsOf({ shape, color }: Scene, paper: Paper): Cloud | null {
    try {
      let image: HTMLImageElement | null = null
      if ('src' in shape && !this.#failed.has(shape.src)) {
        image = this.#load(shape)
        if (!image) return null
      }
      const broken = 'src' in shape && image === null
      const cloud = broken ? null : readShape(shape, color, paper, image)
      if (cloud && cloud.x.length > 0) return cloud
    } catch (error) {
      if ('src' in shape) this.#fails(shape.src, 'may not be read by this page')
      else if (inDevelopment()) console.warn('DotMorph: a shape could not be drawn.', error)
    }
    // What cannot be drawn is written, so there is never a hole in the page.
    const text = labelOf(shape)
    if (!text.trim()) return NONE
    return readShape({ text }, color === 'own' ? 'ink' : color, paper, null)
  }

  /** Reads the shape again, and brings the dots there. */
  #read(how: 'place' | 'fly' | 'ripple' | 'recolor'): void {
    const scene = this.#scene
    if (!scene || !this.#ctx) return
    const paper = this.#measure(scene.gap)
    if (!paper) return
    this.#paper = paper
    const cloud = this.#dotsOf(scene, paper)
    if (!cloud) return
    const known = this.#cloud
    const first = known === NONE
    if (!first && how !== 'place' && same(cloud, known)) return
    this.#cloud = cloud
    if (this.#motion === 'off') this.#start = 'done'
    if (this.#start === 'waiting') this.#swarm.place(field(cloud, paper))
    else if (first || how === 'place' || this.#motion === 'off') this.#swarm.place(cloud)
    else if (how === 'recolor') {
      // A picture has other dots on a light page than on a dark one.
      if (cloud.x.length === known.x.length) this.#swarm.recolor(cloud)
      else this.#swarm.place(cloud)
    } else if (this.#motion === 'calm') this.#swarm.fade(cloud)
    else this.#swarm.fly(cloud, how === 'fly' ? WAVE : RIPPLE)
    if (this.#start === 'there') this.#start = 'done'
    this.#paint()
    this.#listeners.onDrawn()
    this.wake()
  }

  #paint(): void {
    const ctx = this.#ctx
    const image = this.#image
    if (!ctx || !image) return
    const { width, height } = image
    const pixels = this.#pixels
    const density = this.#density
    const [oldLeft, oldTop, oldRight, oldBottom] = this.#dirty
    for (let y = oldTop; y < oldBottom; y++)
      pixels.fill(0, y * width + oldLeft, y * width + oldRight)
    let [left, top, right, bottom] = [width, height, 0, 0]
    this.#swarm.draw((atX, atY, size, strength, red, green, blue) => {
      const x = atX * density
      const y = atY * density
      const radius = size * density
      const reach = radius + 0.5
      const x0 = Math.max(0, Math.floor(x - reach))
      const x1 = Math.min(width, Math.ceil(x + reach))
      const y0 = Math.max(0, Math.floor(y - reach))
      const y1 = Math.min(height, Math.ceil(y + reach))
      if (x0 >= x1 || y0 >= y1 || radius <= 0) return
      if (x0 < left) left = x0
      if (x1 > right) right = x1
      if (y0 < top) top = y0
      if (y1 > bottom) bottom = y1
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
    })
    this.#dirty = right > left ? [left, top, right, bottom] : [0, 0, 0, 0]
    const x = Math.min(left, oldRight > oldLeft ? oldLeft : left)
    const y = Math.min(top, oldBottom > oldTop ? oldTop : top)
    const wide = Math.max(right, oldRight) - x
    const tall = Math.max(bottom, oldBottom) - y
    if (wide > 0 && tall > 0) ctx.putImageData(image, 0, 0, x, y, wide, tall)
  }
}
