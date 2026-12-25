import { gapFor, type Paper, readShape } from '../dot-morph/shape'
import { paperOf, Sheet, sharpnessOf } from '../dot-morph/sheet'
import type { Cloud, DrawDot } from '../dot-morph/swarm'
import { forget, wake } from '../engine/loop'
import { type Palette, readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { Flashes, Sky } from './sky'

/** Dots of the words, at the most, so that there is always room for the bursts beside them. */
const MOST_LETTERS = 1500
/** People see all skies of a page at once, so these share how often something may flash. */
const flashes = new Flashes()
const seconds = () => performance.now() / 1000
/** The share of the sky that words may fill. The rest is for the fireworks. */
const ROOM = { width: 0.94, height: 0.56, narrow: 0.72 }

/**
 * It waits to be seen, plays, stands still for who wants that, or is over. When it is `held` it is
 * stopped and has a new size, so it stands still too, and begins anew when it may go on.
 */
type State = 'waiting' | 'playing' | 'held' | 'still' | 'over'

export interface Script {
  words: string
  /** `Infinity` goes on and on. */
  shows: number
  /** The colour of the words. */
  color: Tone
  colors: readonly Tone[]
  /** The words come back at the end, and stay. */
  stays: boolean
}

interface Options {
  motion: Motion
  /**
   * The box is a part of the page: it plays while it is in sight, and again for every new size.
   * What lies over the page waits for nothing, and plays again only when it gets another width: the
   * address bar of a phone changes the height at any time.
   */
  follows: boolean
  /** A show begins, the first one or one more. */
  onPlay?: () => void
  /** Sparks can write the words, or they cannot, and then the words have to be seen themselves. */
  onWritten?: (written: boolean) => void
  onEnd: () => void
}

/** Plays shows in a box, and draws them. */
export class FireworksStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #sheet: Sheet
  readonly #sky = new Sky(flashes, seconds)
  readonly #options: Options
  readonly #resize: ResizeObserver
  readonly #visibility: IntersectionObserver
  readonly #dot: DrawDot = (x, y, radius, strength, red, green, blue) =>
    this.#sheet.dot(x, y, radius, strength, red, green, blue)
  readonly #fonts = () => {
    this.#words = null
    if (this.#state !== 'waiting' && this.#state !== 'playing') this.#stand()
  }
  #motion: Motion
  #script: Script | null = null
  #state: State = 'waiting'
  #done = 0
  #told = false
  #paused = false
  #visible = true
  #frames = 0
  #words: Cloud | null = null
  #paper: Omit<Paper, 'gap'> | null = null
  #palette: Palette | null = null
  #revision = ''
  #gone = false

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, options: Options) {
    this.#box = box
    this.#canvas = canvas
    this.#sheet = new Sheet(canvas)
    this.#options = options
    this.#motion = options.motion
    this.#resize = new ResizeObserver(() => {
      const { width, height, density } = this.#paper ?? {}
      const { clientWidth, clientHeight } = box
      if (clientWidth === width && !options.follows) return
      if (clientWidth === width && clientHeight === height && sharpnessOf(box) === density) return
      this.#paper = null
      if (this.#state === 'waiting') this.wake()
      else this.#restart()
    })
    this.#resize.observe(box)
    this.#visibility = new IntersectionObserver((entries) => {
      this.#visible = entries.at(-1)?.isIntersecting ?? true
      this.wake()
    })
    this.#visibility.observe(canvas)
    document.fonts?.addEventListener('loadingdone', this.#fonts)
  }

  /** False in a browser that gives no canvas. */
  get draws(): boolean {
    return this.#sheet.draws
  }

  /** Other words are another show. Other colours are for the bursts that come. */
  play(script: Script): void {
    const before = this.#script
    this.#script = script
    if (!before) this.wake()
    else if (before.words !== script.words || before.shows !== script.shows) {
      this.#done = 0
      this.#told = false
      if (this.#state === 'over') this.#state = 'playing'
      if (this.#state !== 'waiting') this.#restart()
    } else {
      this.#words = null
      this.#dress()
      if (this.#state !== 'waiting' && this.#state !== 'playing') this.#stand()
    }
  }

  setMotion(motion: Motion): void {
    if (motion === this.#motion) return
    this.#motion = motion
    if (this.#state !== 'waiting' && this.#state !== 'over') this.#restart()
    this.wake()
  }

  /** Reads the colours again, for example after a theme change. */
  refresh(revision: string): void {
    if (revision === this.#revision) return
    this.#revision = revision
    this.#palette = null
    this.#paper = null
    this.#words = null
    if (this.#state === 'waiting') return
    this.#dress()
    if (this.#state !== 'playing') this.#stand()
  }

  pause(paused: boolean): void {
    this.#paused = paused
    this.wake()
  }

  /** Sends a rocket to a place on the screen. */
  press({ x, y }: { x: number; y: number }): void {
    const paper = this.#paper
    if (this.#motion !== 'lively' || this.#paused || !paper || this.#state === 'waiting') return
    const { left, top, width, height } = this.#canvas.getBoundingClientRect()
    if (width === 0 || height === 0) return
    this.#sky.press(((x - left) * paper.width) / width, ((y - top) * paper.height) / height)
    this.wake()
  }

  wake(): void {
    if (!this.#gone && this.#sheet.draws) wake(this)
  }

  step(dt: number): boolean {
    if (!this.#script) return false
    if (this.#options.follows && !this.#visible) return false
    if (this.#state === 'waiting') {
      // The browser says only after the first frame whether the box is in sight.
      if (++this.#frames < 4) return true
      const state = this.#restart()
      // Without a size, it goes on when it gets one. Over the page there is nothing to wait for.
      if (state === 'waiting' && !this.#options.follows) this.#end()
      if (state !== 'playing') return false
    }
    if (this.#state === 'still' || this.#paused) return false
    if (this.#state === 'held') this.#begin()
    const more = this.#sky.step(dt)
    this.#paint()
    if (more) return true
    if (this.#state === 'over') return false
    this.#done++
    if (this.#done < this.#script.shows) {
      this.#begin()
      return true
    }
    this.#state = 'over'
    if (this.#script.stays) {
      const words = this.#read()
      if (words) this.#sky.write(words, true)
    }
    this.#end()
    return true
  }

  destroy(): void {
    this.#gone = true
    forget(this)
    this.#sky.clear()
    this.#resize.disconnect()
    this.#visibility.disconnect()
    document.fonts?.removeEventListener('loadingdone', this.#fonts)
  }

  #end(): void {
    if (this.#told) return
    this.#told = true
    this.#options.onEnd()
  }

  /** Tells the sky how large it is and which colours it has. False for a box without a size. */
  #dress(): boolean {
    const { clientWidth: width, clientHeight: height } = this.#box
    if (!this.#script || width === 0 || height === 0) return false
    this.#palette ??= readPalette(this.#canvas)
    if (!this.#paper) this.#words = null
    this.#paper ??= paperOf(this.#box, this.#palette)
    const { paint, density } = this.#paper
    this.#sheet.fit(width, height, density)
    const { colors, color } = this.#script
    this.#sky.look = {
      width,
      height,
      gap: gapFor(width, undefined, density),
      colors: (colors.length > 0 ? colors : [color]).map(paint),
    }
    return true
  }

  /** The words as dots in the middle of the sky. */
  #read(): Cloud | null {
    if (this.#words) return this.#words
    const paper = this.#paper
    const { words = '', color = 'accent' } = this.#script ?? {}
    if (!paper || !words.trim()) return null
    const width = paper.width * ROOM.width
    const height = paper.height * (paper.width < 520 ? ROOM.narrow : ROOM.height)
    const [left, top] = [(paper.width - width) / 2, (paper.height - height) / 2]
    const small = { ...paper, width, height }
    let gap = gapFor(width, undefined, paper.density)
    let cloud = readShape({ text: words }, color, { ...small, gap }, null)
    if (cloud && cloud !== 'words' && cloud.x.length > MOST_LETTERS) {
      gap = gapFor(width, gap * Math.sqrt(cloud.x.length / MOST_LETTERS), paper.density)
      const fewer = readShape({ text: words }, color, { ...small, gap }, null)
      if (fewer !== 'words') cloud = fewer
    }
    this.#options.onWritten?.(cloud !== 'words')
    if (!cloud || cloud === 'words') return null
    this.#words = { ...cloud, x: cloud.x.map((n) => n + left), y: cloud.y.map((n) => n + top) }
    return this.#words
  }

  #restart(): State {
    if (!this.#dress()) return this.#state
    if (this.#motion !== 'lively') {
      this.#state = 'still'
      this.#stand()
      this.#end()
    } else if (this.#state === 'over' || this.#done >= (this.#script?.shows ?? 1)) {
      this.#state = 'over'
      this.#stand()
      this.#end()
    } else if (this.#paused) {
      this.#state = 'held'
      this.#stand()
    } else this.#begin()
    this.wake()
    return this.#state
  }

  /** The picture of a sky in which nothing moves. */
  #stand(): void {
    if (!this.#dress()) return
    const words = this.#read()
    if (this.#state !== 'over') this.#sky.still(words)
    else {
      this.#sky.clear()
      if (words && this.#script?.stays) this.#sky.write(words)
    }
    this.#paint()
  }

  #begin(): void {
    this.#state = 'playing'
    if (!this.#dress()) return
    this.#told = false
    this.#options.onPlay?.()
    const words = this.#read()
    const wide = (this.#paper?.width ?? 0) > 520
    this.#sky.clear()
    this.#sky.start({ words, bursts: words ? (wide ? 8 : 6) : 9 })
  }

  #paint(): void {
    this.#sheet.clear()
    this.#sky.draw(this.#dot)
    this.#sheet.show()
  }
}
