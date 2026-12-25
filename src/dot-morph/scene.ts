import { forget, wake } from '../engine/loop'
import { type Palette, readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { paperOf, Sheet, sharpnessOf } from './sheet'

/** Draws dots, on a canvas or into the picture that a server sends. */
export interface Pen {
  /** `tone` is the place of its colour in the `tones` of the scene. Lengths are CSS pixels. */
  dot(x: number, y: number, radius: number, strength: number, tone: number): void
}

/** Something made of dots that moves. It knows nothing of the page, so a server can draw it too. */
export interface Scene {
  readonly tones: readonly Tone[]
  /** It has this much room from now on. `onDark` is true for light dots on a dark page. */
  fit(width: number, height: number, onDark: boolean): void
  /** `dt` seconds pass, or none. Returns true while it needs more frames. */
  step(dt: number, motion: Motion): boolean
  draw(pen: Pen): void
}

export interface Spot {
  x: number
  y: number
}

/** Shows a scene in a box: in its size and its colours, and only while somebody can see it. */
export class SceneStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #scene: Scene
  readonly #sheet: Sheet
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #pen: Pen
  #motion: Motion
  #palette: Palette | null = null
  #tones: readonly Tone[] = []
  #paints: Uint8Array = new Uint8Array(0)
  #revision = ''
  #size = ''
  #visible = true
  #gone = false

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, scene: Scene, motion: Motion) {
    this.#box = box
    this.#canvas = canvas
    this.#scene = scene
    this.#motion = motion
    this.#sheet = new Sheet(canvas)
    const sheet = this.#sheet
    this.#pen = {
      dot: (x, y, radius, strength, tone) => {
        const paints = this.#paints
        const at = tone * 3
        sheet.dot(
          x,
          y,
          radius,
          Math.min(1, strength),
          paints[at] ?? 0,
          paints[at + 1] ?? 0,
          paints[at + 2] ?? 0,
        )
      },
    }
    this.#resize = new ResizeObserver(() => {
      if (this.#look() !== this.#size) this.#fit()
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
        this.wake()
      },
      { rootMargin: '40px' },
    )
    this.#visibility.observe(canvas)
    this.#fit()
  }

  setMotion(motion: Motion): void {
    this.#motion = motion
    this.wake()
  }

  /** Reads the colours again, for example after a theme change. */
  refresh(revision: string): void {
    if (revision === this.#revision) return
    this.#revision = revision
    this.#palette = null
    this.#fit()
  }

  wake(): void {
    if (!this.#gone && this.#sheet.draws) wake(this)
  }

  step(dt: number): boolean {
    // Out of sight it stands, and goes on from there.
    if (!this.#visible || this.#size === '') return false
    const more = this.#scene.step(dt, this.#motion)
    this.#paint()
    return more
  }

  /** From a place on the screen to one in the scene. The page can show it larger than it is. */
  inside(x: number, y: number): Spot {
    const { left, top, width, height } = this.#canvas.getBoundingClientRect()
    const { clientWidth, clientHeight } = this.#canvas
    return {
      x: ((x - left) * clientWidth) / (width || 1),
      y: ((y - top) * clientHeight) / (height || 1),
    }
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  #look(): string {
    const { clientWidth, clientHeight } = this.#box
    return `${clientWidth} ${clientHeight} ${sharpnessOf(this.#box)}`
  }

  #fit(): void {
    const { clientWidth: width, clientHeight: height } = this.#box
    if (width === 0 || height === 0 || !this.#sheet.draws) return
    this.#size = this.#look()
    this.#palette ??= readPalette(this.#canvas)
    const paper = paperOf(this.#box, this.#palette)
    this.#tones = []
    this.#sheet.fit(width, height, paper.density)
    this.#scene.fit(width, height, paper.onDark('ink'))
    this.#scene.step(0, this.#motion)
    // At once, because a canvas that gets another size is empty.
    this.#paint()
    this.wake()
  }

  #paint(): void {
    const { tones } = this.#scene
    if (tones !== this.#tones) {
      this.#tones = tones
      this.#palette ??= readPalette(this.#canvas)
      const { paint } = paperOf(this.#box, this.#palette)
      this.#paints = Uint8Array.from(
        tones.flatMap((tone) => {
          const color = paint(tone)
          return [color & 255, (color >> 8) & 255, (color >> 16) & 255]
        }),
      )
    }
    this.#sheet.clear()
    this.#scene.draw(this.#pen)
    this.#sheet.show()
  }
}

/** Where somebody points. What answers to it swells when it arrives, and goes when it leaves. */
export class Pointer {
  x = 0
  y = 0
  /** From 0 to 1. */
  on = 0
  #goal: Spot | null = null

  to(at: Spot | null): void {
    // It appears where the pointer is, and does not fly there from where it last was.
    if (at && this.on < 0.02) Object.assign(this, at)
    this.#goal = at
  }

  get there(): boolean {
    return this.#goal !== null
  }

  /** Returns true while it is on its way. */
  step(dt: number, still: boolean): boolean {
    const goal = still ? null : this.#goal
    const wanted = goal ? 1 : 0
    this.on += (wanted - this.on) * (still ? 1 : 1 - Math.exp(-dt * (wanted ? 8 : 4)))
    if (Math.abs(wanted - this.on) < 0.01) this.on = wanted
    if (!goal) return this.on !== wanted
    const share = 1 - Math.exp(-dt * 14)
    const far = Math.hypot(goal.x - this.x, goal.y - this.y)
    this.x += (goal.x - this.x) * share
    this.y += (goal.y - this.y) * share
    return this.on !== wanted || far > 0.4
  }
}

/** A number from a page, within what makes sense, or `other` when it is none. */
export const within = (
  value: number | null | undefined,
  least: number,
  most: number,
  other: number,
): number =>
  typeof value !== 'number' || Number.isNaN(value) ? other : Math.min(most, Math.max(least, value))
