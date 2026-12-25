import { Sheet, sharpnessOf } from '../dot-morph/sheet'
import { forget, wake } from '../engine/loop'
import { type Palette, readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { Bars } from './bars'
import { Brush } from './brush'
import { type Beat, type Ear, fade, quiet, type Sound } from './ear'
import { Rings } from './rings'
import { Sky } from './sky'
import type { View } from './view'

const VIEWS = { rings: Rings, bars: Bars, sky: Sky }
export type DotBeatView = keyof typeof VIEWS

/** Milliseconds between two looks at a silent source. Nothing is drawn in between. */
const PEEK = 100
/** Seconds of silence after which it rests. */
const RESTS = 0.6
/** Seconds between two pictures of the gauge. It is news, and must not flicker. */
const CALM = 0.25
/** Seconds that a new picture takes to appear. */
const ARRIVES = 0.35

const viewOf = (name: DotBeatView): View => new (Object.hasOwn(VIEWS, name) ? VIEWS[name] : Rings)()

/** Draws what an ear hears, and rests in silence, out of sight and when nobody plays. */
export class BeatStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #sheet: Sheet
  readonly #brush: Brush
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #onBeat: (beat: Beat) => void
  #view: View
  #name: DotBeatView
  #tone: Tone
  #motion: Motion
  #ear: Ear | null = null
  /** That of the ear, or what is left of the one before. */
  #sound: Sound = quiet()
  #poked = Number.NEGATIVE_INFINITY
  #palette: Palette | null = null
  #revision = ''
  #visible = true
  #still = false
  #quietFor = 0
  #sinceGauge = 0
  #gauge = 0
  #timer: ReturnType<typeof setInterval> | undefined
  #width = 0
  #height = 0
  #density = 0
  #gone = false

  constructor(
    box: HTMLElement,
    canvas: HTMLCanvasElement,
    look: { view: DotBeatView; color: Tone; motion: Motion; onBeat: (beat: Beat) => void },
  ) {
    this.#box = box
    this.#canvas = canvas
    this.#sheet = new Sheet(canvas)
    this.#brush = new Brush(this.#sheet)
    this.#name = look.view
    this.#view = viewOf(look.view)
    this.#tone = look.color
    this.#motion = look.motion
    this.#onBeat = look.onBeat
    this.#resize = new ResizeObserver(() => this.#fit())
    try {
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

  listen(ear: Ear | null): void {
    if (ear === this.#ear) return
    this.#ear = ear
    if (ear) this.#sound = ear.sound
    this.wake()
  }

  /** A press is a beat as well, also when nothing plays. */
  poke(): void {
    const now = performance.now()
    if (!this.#lively || now - this.#poked < 334) return
    this.#poked = now
    this.#sound.beat = Math.max(0.8, this.#sound.beat)
    this.#sound.flash = this.#sound.beat
    this.#sound.beats++
    this.wake()
  }

  show(view: DotBeatView, color: Tone): void {
    if (color !== this.#tone) {
      this.#tone = color
      this.#palette = null
    }
    if (view !== this.#name) {
      this.#name = view
      this.#view = viewOf(view)
      this.#view.resize(this.#width, this.#height)
      this.#brush.strength = this.#motion === 'off' ? 1 : 0
    }
    this.#paint()
    this.wake()
  }

  setMotion(motion: Motion): void {
    if (motion === this.#motion) return
    this.#motion = motion
    this.#sinceGauge = CALM
    if (motion === 'off') this.#brush.strength = 1
    this.#paint()
    this.wake()
  }

  /** The reader stopped the movement. It goes on to say that it hears. */
  hold(still: boolean): void {
    this.#still = still
    this.#sinceGauge = CALM
    this.#paint()
    this.wake()
  }

  refresh(revision: string): void {
    if (revision === this.#revision) return
    this.#revision = revision
    this.#palette = null
    this.#paint()
  }

  wake(): void {
    if (this.#gone) return
    clearInterval(this.#timer)
    this.#timer = undefined
    this.#quietFor = 0
    wake(this)
  }

  step(dt: number): boolean {
    if (!this.#visible) return false
    const ear = this.#ear
    const beat = ear?.hear(dt) ?? null
    const sound = this.#sound
    if (!ear) fade(sound, dt)
    const arrives = this.#brush.strength < 1
    if (arrives) this.#brush.strength = Math.min(1, this.#brush.strength + dt / ARRIVES)
    let moves = arrives || sound.level > 0 || sound.beat > 0 || sound.bands.some((one) => one > 0)
    if (this.#lively) {
      if (this.#view.step(sound, dt)) moves = true
      this.#paint()
    } else {
      this.#sinceGauge += dt
      if (this.#sinceGauge >= CALM || arrives) {
        this.#sinceGauge = 0
        const level = Math.round(sound.level * 40) / 40
        if (level !== this.#gauge || arrives) {
          this.#gauge = level
          this.#paint()
        }
      }
      if (this.#gauge > 0) moves = true
    }
    if (beat) this.#onBeat(beat)
    this.#quietFor = moves ? 0 : this.#quietFor + dt
    // A frame can have no time in it, so one alone does not say that all is over.
    if (this.#quietFor <= (ear ? RESTS : 0.05)) return true
    this.#peek()
    return false
  }

  destroy(): void {
    this.#gone = true
    clearInterval(this.#timer)
    forget(this)
    this.#resize.disconnect()
    this.#visibility.disconnect()
  }

  get #lively(): boolean {
    return this.#motion === 'lively' && !this.#still
  }

  /** Looks now and then whether there is a sound again, without a frame for it. */
  #peek(): void {
    const ear = this.#ear
    clearInterval(this.#timer)
    if (!ear || this.#gone) return
    this.#timer = setInterval(() => {
      if (ear.volume() > 0 && !document.hidden) this.wake()
    }, PEEK)
  }

  #fit(): void {
    const { clientWidth: width, clientHeight: height } = this.#box
    const density = sharpnessOf(this.#box)
    if (width === 0 || height === 0) return
    if (width === this.#width && height === this.#height && density === this.#density) return
    this.#sheet.fit(width, height, density)
    if (width !== this.#width || height !== this.#height) this.#view.resize(width, height)
    this.#width = width
    this.#height = height
    this.#density = density
    this.#paint()
    this.wake()
  }

  #paint(): void {
    if (this.#width === 0 || !this.#sheet.draws) return
    if (!this.#palette) {
      this.#palette = readPalette(this.#canvas)
      this.#brush.color(this.#palette, this.#tone)
    }
    this.#sheet.clear()
    if (this.#lively) this.#view.draw(this.#sound, this.#brush)
    else this.#view.gauge(this.#gauge, this.#brush)
    this.#sheet.show()
  }
}
