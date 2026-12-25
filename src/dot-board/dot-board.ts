import { forget, wake } from '../engine/loop'
import { noise } from '../engine/painters/shared'
import { type Palette, readPalette } from '../engine/palette'
import type { Motion, Tone } from '../engine/wire'
import { makeStamps, type Stamps, WHOLE } from './stamps'

const EASES = ['linear', 'settle', 'glide', 'pop'] as const

/**
 * `settle` is fast and then slower, for most things. `glide` is slow at both ends. `pop` goes a
 * little past its end, and back.
 */
export type Ease = (typeof EASES)[number]

/**
 * Where a dot is after a share of its time. Not a table of functions: a call through a table makes
 * a new number for every dot in every frame, which is 17 megabytes of garbage in a second.
 */
function eased(ease: number, t: number): number {
  // Multiplied out, because `**` takes almost twice as long for a whole board.
  const left = 1 - t
  switch (ease) {
    case 1:
      return 1 - left * left * left
    case 2:
      return t * t * (3 - 2 * t)
    case 3:
      return 1 - 2.4 * left * left * left + 1.4 * left * left
    default:
      return t
  }
}

/** How a dot gets to its next state. Make it once and use it for many dots. */
export interface Move {
  seconds: number
  ease: Ease
  /** How much larger and brighter it is halfway, also if it ends as it began. */
  swell?: number | undefined
}

export interface DotBoardOptions {
  columns: number
  rows: number
  /** CSS pixels from one dot to the next. It becomes whole pixels of the screen, never more than this. */
  gap: number
  motion: Motion
  /** How uneven the dots are, from 0 to 1. As much as in a wire when left out. */
  grain?: number | undefined
  /**
   * Runs before the dots move, to give them new states. Returns true while it needs more frames.
   * Out of sight it is told that motion is off.
   */
  onStep?: ((dt: number, motion: Motion) => boolean) | undefined
  /**
   * Runs after the page was zoomed or moved to another screen. The board has other `pixels` then, so
   * a picture has to be made again, and dots can be a little closer together.
   */
  onScreen?: (() => void) | undefined
}

/** Pixels of the screen for each CSS pixel. */
const densityNow = () => Math.min(3, devicePixelRatio || 1)

/** A colour that is not from the theme, such as one from a picture. */
export const rgb = (red: number, green: number, blue: number): number =>
  red | (green << 8) | (blue << 16)

/** Tones from here on are the ones that `tone()` gave out. Below are the colours of `rgb()`. */
const NAMED = 1 << 24
/** Instead of a tone: the part of `picture` that is under the dot. */
export const PICTURE = 1 << 25

/** The most pixels to draw. A larger board is drawn less finely, or phones would refuse it. */
const MOST_PIXELS = 12_000_000

const GRAIN = 0.24

function mix(from: number, to: number, share: number): number {
  if (from === to) return to
  const red = (from & 255) + ((to & 255) - (from & 255)) * share
  const green = ((from >> 8) & 255) + (((to >> 8) & 255) - ((from >> 8) & 255)) * share
  const blue = ((from >> 16) & 255) + (((to >> 16) & 255) - ((from >> 16) & 255)) * share
  return red | (green << 8) | (blue << 16)
}

/**
 * What every dot is next. Write into these, then call `go`. A call for each dot instead would make
 * two new numbers every time, which is a megabyte of garbage in a second.
 */
export interface NextDots {
  /** 0 is nothing, 1 touches the neighbours, and `WHOLE` fills the cell. */
  readonly size: Float32Array
  /** From 0 to 1. */
  readonly strength: Float32Array
  /** From `board.tone()` or `rgb()`, or `PICTURE`. */
  readonly tone: Uint32Array
  /** Seconds before it goes. It makes a wave, when it grows from one dot to the next. */
  readonly delay: Float32Array
}

const makeNext = (length: number): NextDots => ({
  size: new Float32Array(length),
  strength: new Float32Array(length),
  tone: new Uint32Array(length).fill(NAMED),
  delay: new Float32Array(length),
})

/** One number per dot in each, so that thousands of dots cost no objects. */
const makeDots = (length: number) => ({
  size: new Float32Array(length),
  strength: new Float32Array(length),
  color: new Uint32Array(length),
  /** How much of the picture shows in the dot, instead of its colour. */
  picture: new Float32Array(length),
  fromSize: new Float32Array(length),
  fromStrength: new Float32Array(length),
  fromColor: new Uint32Array(length),
  fromPicture: new Float32Array(length),
  toSize: new Float32Array(length),
  toStrength: new Float32Array(length),
  toTone: new Uint32Array(length).fill(NAMED),
  /** Seconds since it began to move. Below zero it still waits. */
  age: new Float32Array(length),
  seconds: new Float32Array(length),
  swell: new Float32Array(length),
  ease: new Uint8Array(length),
  moves: new Uint8Array(length),
  /** Pixels along each side of its cell where nothing was drawn the last time. */
  margin: new Uint8Array(length).fill(255),
  /** The dots that move, in no order. */
  moving: new Uint32Array(length),
  /** The same dot is always as uneven, so it never flickers. */
  grain: Float32Array.from({ length }, (_, i) => noise(i * 3.7)),
})

/**
 * A grid of dots on a canvas. Each one has a size, a strength and a tone, and goes to the next in
 * its own time. It draws only what changed, and rests when nothing does.
 */
export class DotBoard {
  readonly #canvas: HTMLCanvasElement
  readonly #ctx: CanvasRenderingContext2D | null
  readonly #visibility: IntersectionObserver
  readonly #resolution: ResizeObserver
  #options: DotBoardOptions
  #next = makeNext(0)
  #dots = makeDots(0)
  #count = 0
  #visible = true
  #act: (() => void) | null = null
  #frames = 0

  #tones: Tone[] = ['ink']
  #colors: number[] = []
  #palette: Palette | null = null
  #paletteKey = ''

  #density = 0
  /** Pixels of the screen from one dot to the next. */
  #pitch = 0
  #stamps: Stamps = { steps: 0, cover: new Uint8Array(0), margin: new Uint8Array(1) }
  #image: ImageData | null = null
  #pixels = new Uint32Array(0)
  #picture: Uint32Array | null = null
  /** The part of the canvas that is no longer right, in dots. */
  #left = 0
  #top = 0
  #right = 0
  #bottom = 0
  #stale = true

  constructor(canvas: HTMLCanvasElement, options: DotBoardOptions) {
    this.#canvas = canvas
    this.#ctx = canvas.getContext('2d')
    this.#options = options
    this.#visibility = new IntersectionObserver(
      (entries) => {
        this.#visible = entries.at(-1)?.isIntersecting ?? true
        this.wake()
      },
      { rootMargin: '60px' },
    )
    this.#visibility.observe(canvas)
    // For a page that is zoomed or moves to another screen. Its size in CSS pixels stays the same.
    this.#resolution = new ResizeObserver(() => this.wake())
    try {
      this.#resolution.observe(canvas, { box: 'device-pixel-content-box' })
    } catch {
      this.#resolution.observe(canvas)
    }
    this.#next = makeNext(options.columns * options.rows)
    this.#dots = makeDots(options.columns * options.rows)
    this.#fit()
    this.wake()
  }

  /** Other arrays after the board got another number of dots, so do not keep them. */
  get next(): NextDots {
    return this.#next
  }

  get columns(): number {
    return this.#options.columns
  }

  get rows(): number {
    return this.#options.rows
  }

  get length(): number {
    return this.#options.columns * this.#options.rows
  }

  /** Pixels of the screen that the board is wide and high. A `picture` must have this size. */
  get pixels(): readonly [width: number, height: number] {
    return [this.#options.columns * this.#pitch, this.#options.rows * this.#pitch]
  }

  /** Dots that are in the old and the new board stay as they are. */
  update(options: Partial<DotBoardOptions>): void {
    const old = this.#options
    this.#options = { ...old, ...options }
    const { columns, rows, gap, motion } = this.#options
    if (columns !== old.columns || rows !== old.rows) this.#reshape(old.columns, old.rows)
    else if (gap !== old.gap || this.#density !== densityNow()) this.#fit()
    if (motion === 'off') {
      this.#seen()
      this.settle()
    }
    // A new size clears the canvas, so draw now instead of showing an empty frame.
    if (this.#stale && this.#visible) this.#paint()
    this.wake()
  }

  /** Reads the colours again when `key` differs from the last one, for example after a theme change. */
  refresh(key: string): void {
    if (key === this.#paletteKey) return
    this.#paletteKey = key
    this.#palette = null
    this.#colors = []
    const { color, fromColor, toTone } = this.#dots
    for (let dot = 0; dot < color.length; dot++) {
      const tone = toTone[dot] ?? 0
      if (tone !== PICTURE) fromColor[dot] = color[dot] = this.#colorOf(tone)
    }
    this.#stale = true
    this.wake()
  }

  /** A number for `next.tone`. Ask once and keep it. */
  tone(name: Tone): number {
    const known = this.#tones.indexOf(name)
    return NAMED + (known < 0 ? this.#tones.push(name) - 1 : known)
  }

  /** How light a tone is, from 0 to 1. Says whether dots are light on dark or dark on light. */
  lightness(name: Tone): number {
    const color = this.#colorOf(this.tone(name))
    return (
      ((color & 255) * 0.2126 + ((color >> 8) & 255) * 0.7152 + ((color >> 16) & 255) * 0.0722) /
      255
    )
  }

  /**
   * Sends every dot that is not yet what `next` says on its way, or changes it at once without a
   * move. A dot that is already going there is left alone. A move with a `swell` passes through
   * all dots, except those with an endless `delay`.
   */
  go(move?: Move): void {
    const still = this.#options.motion === 'off'
    const seconds = still ? 0 : (move?.seconds ?? 0)
    const swell = still ? 0 : (move?.swell ?? 0)
    const ease = move ? EASES.indexOf(move.ease) : 0
    const { size, strength, tone, delay } = this.#next
    const d = this.#dots
    for (let dot = 0; dot < size.length; dot++) {
      const nextTone = tone[dot] ?? NAMED
      const same =
        size[dot] === d.toSize[dot] &&
        strength[dot] === d.toStrength[dot] &&
        nextTone === d.toTone[dot]
      const moves = d.moves[dot] === 1
      if (same && (moves || swell === 0 || delay[dot] === Number.POSITIVE_INFINITY)) continue

      d.fromSize[dot] = d.size[dot] ?? 0
      d.fromStrength[dot] = d.strength[dot] ?? 0
      d.fromPicture[dot] = d.picture[dot] ?? 0
      // Nothing is seen of the old colour, so it must not shine through on the way.
      const unseen = d.strength[dot] === 0 || d.size[dot] === 0 || d.picture[dot] === 1
      d.fromColor[dot] =
        unseen && nextTone !== PICTURE ? this.#colorOf(nextTone) : (d.color[dot] ?? 0)
      d.toSize[dot] = size[dot] ?? 0
      d.toStrength[dot] = strength[dot] ?? 0
      d.toTone[dot] = nextTone
      d.swell[dot] = swell
      d.seconds[dot] = seconds
      d.ease[dot] = ease
      d.age[dot] = still ? 0 : -(delay[dot] ?? 0)
      if (moves) continue
      d.moves[dot] = 1
      d.moving[this.#count++] = dot
    }
    if (this.#count > 0) this.wake()
  }

  /**
   * Does something once the board can be seen, so that nobody misses how it arrives. At once when
   * motion is off. A second call before that takes the place of the first.
   */
  whenSeen(act: () => void): void {
    this.#act = act
    if (this.#options.motion === 'off') this.#seen()
    this.wake()
  }

  /** Puts every dot where it is going, and shows it now, not in the next frame. */
  settle(): void {
    this.#advance(Number.POSITIVE_INFINITY)
    this.#paint()
  }

  /** What the dots with the tone `PICTURE` show. One number per pixel of the board, as in an image. */
  setPicture(picture: Uint32Array | null): void {
    this.#picture = picture
    this.#stale = true
    this.wake()
  }

  /** Where something on the screen is, in dots. Between two of them it is a fraction. */
  locate(clientX: number, clientY: number): [column: number, row: number] {
    const { left, top, width, height } = this.#canvas.getBoundingClientRect()
    if (width === 0 || height === 0) return [-1, -1]
    return [
      ((clientX - left) / width) * this.columns - 0.5,
      ((clientY - top) / height) * this.rows - 0.5,
    ]
  }

  /** The dot at a place on the screen, or -1 beside the board. */
  dotAt(clientX: number, clientY: number): number {
    const [x, y] = this.locate(clientX, clientY)
    const column = Math.round(x)
    const row = Math.round(y)
    const outside = column < 0 || row < 0 || column >= this.columns || row >= this.rows
    return outside ? -1 : row * this.columns + column
  }

  wake(): void {
    wake(this)
  }

  /** Returns true while more frames are needed. */
  step(dt: number): boolean {
    const { motion, onStep, onScreen } = this.#options
    if (this.#density !== densityNow()) {
      this.#fit()
      onScreen?.()
    }
    const visible = this.#visible
    // The browser says only after the first frame whether the board is in sight.
    if (visible && this.#act && ++this.#frames > 2) this.#seen()
    const waits = this.#act !== null
    const more = onStep?.(dt, visible ? motion : 'off') ?? false
    // Out of sight everything is at once where it goes, and nothing is drawn.
    this.#advance(visible ? dt : Number.POSITIVE_INFINITY)
    if (visible) this.#paint()
    return visible && (more || waits || this.#count > 0)
  }

  destroy(): void {
    forget(this)
    this.#visibility.disconnect()
    this.#resolution.disconnect()
  }

  #seen(): void {
    const act = this.#act
    this.#act = null
    act?.()
  }

  #colorOf(tone: number): number {
    if (tone < NAMED) return tone
    const at = tone - NAMED
    const known = this.#colors[at]
    if (known !== undefined) return known
    this.#palette ??= readPalette(this.#canvas)
    const [red = 0, green = 0, blue = 0] =
      this.#palette
        .solid(this.#tones[at] ?? 'ink')
        .match(/\d+/g)
        ?.map(Number) ?? []
    const color = rgb(red, green, blue)
    this.#colors[at] = color
    return color
  }

  #reshape(oldColumns: number, oldRows: number): void {
    const { columns, rows } = this.#options
    this.settle()
    const old = this.#dots
    const dots = makeDots(columns * rows)
    const next = makeNext(columns * rows)
    for (let row = 0; row < Math.min(rows, oldRows); row++) {
      for (let column = 0; column < Math.min(columns, oldColumns); column++) {
        const from = row * oldColumns + column
        const to = row * columns + column
        next.size[to] = dots.size[to] = dots.toSize[to] = old.size[from] ?? 0
        next.strength[to] = dots.strength[to] = dots.toStrength[to] = old.strength[from] ?? 0
        next.tone[to] = dots.toTone[to] = old.toTone[from] ?? NAMED
        dots.color[to] = old.color[from] ?? 0
        dots.picture[to] = old.picture[from] ?? 0
      }
    }
    this.#dots = dots
    this.#next = next
    this.#picture = null
    this.#fit()
  }

  #fit(): void {
    const { columns, rows, gap } = this.#options
    const screen = densityNow()
    const area = Math.max(1, columns * rows) * gap * gap
    const density = Math.min(screen, Math.sqrt(MOST_PIXELS / area))
    // Whole pixels, because dots that fall between them all look a little different.
    const pitch = Math.max(1, Math.floor(gap * density + 0.01))
    this.#density = screen
    this.#stale = true
    if (pitch !== this.#pitch) {
      this.#pitch = pitch
      this.#stamps = makeStamps(pitch)
      this.#picture = null
    }
    const canvas = this.#canvas
    const width = Math.max(1, columns * pitch)
    const height = Math.max(1, rows * pitch)
    canvas.style.width = `${width / density}px`
    canvas.style.height = `${height / density}px`
    if (!this.#ctx || (this.#image?.width === width && this.#image.height === height)) return
    canvas.width = width
    canvas.height = height
    this.#image = this.#ctx.createImageData(width, height)
    this.#pixels = new Uint32Array(this.#image.data.buffer)
  }

  /** Moves every dot that moves. */
  #advance(dt: number): void {
    const d = this.#dots
    // From the back, because the last one takes the place of one that has arrived.
    for (let i = this.#count - 1; i >= 0; i--) {
      const dot = d.moving[i] ?? 0
      const age = (d.age[dot] ?? 0) + dt
      d.age[dot] = age
      if (age < 0) continue
      const seconds = d.seconds[dot] ?? 0
      const tone = d.toTone[dot] ?? 0
      const toPicture = tone === PICTURE ? 1 : 0
      if (age >= seconds) {
        d.size[dot] = d.toSize[dot] ?? 0
        d.strength[dot] = d.toStrength[dot] ?? 0
        d.picture[dot] = toPicture
        if (toPicture === 0) d.color[dot] = this.#colorOf(tone)
        d.moves[dot] = 0
        this.#count--
        d.moving[i] = d.moving[this.#count] ?? 0
      } else {
        const time = age / seconds
        const share = eased(d.ease[dot] ?? 0, time)
        const swell = (d.swell[dot] ?? 0) * 4 * time * (1 - time)
        const fromSize = d.fromSize[dot] ?? 0
        const fromStrength = d.fromStrength[dot] ?? 0
        const fromPicture = d.fromPicture[dot] ?? 0
        d.size[dot] = fromSize + ((d.toSize[dot] ?? 0) - fromSize) * share + swell
        d.strength[dot] = fromStrength + ((d.toStrength[dot] ?? 0) - fromStrength) * share + swell
        d.picture[dot] = fromPicture + (toPicture - fromPicture) * Math.min(1, share)
        if (toPicture === 0)
          d.color[dot] = mix(d.fromColor[dot] ?? 0, this.#colorOf(tone), Math.min(1, share))
      }
      if (!this.#stale) this.#stamp(dot)
    }
  }

  #paint(): void {
    if (!this.#ctx || !this.#image) return
    if (this.#stale) {
      this.#stale = false
      this.#pixels.fill(0)
      this.#dots.margin.fill(255)
      for (let dot = 0; dot < this.length; dot++) this.#stamp(dot)
      this.#left = this.#top = 0
      this.#right = this.columns
      this.#bottom = this.rows
    }
    if (this.#right <= this.#left) return
    const pitch = this.#pitch
    this.#ctx.putImageData(
      this.#image,
      0,
      0,
      this.#left * pitch,
      this.#top * pitch,
      (this.#right - this.#left) * pitch,
      (this.#bottom - this.#top) * pitch,
    )
    this.#left = this.columns
    this.#top = this.rows
    this.#right = this.#bottom = 0
  }

  /** Copies one dot into its cell of the image. */
  #stamp(dot: number): void {
    const pixels = this.#pixels
    if (pixels.length === 0) return
    const d = this.#dots
    const pitch = this.#pitch
    const width = this.columns * pitch
    const column = dot % this.columns
    const row = (dot - column) / this.columns
    if (column < this.#left) this.#left = column
    if (column >= this.#right) this.#right = column + 1
    if (row < this.#top) this.#top = row
    if (row >= this.#bottom) this.#bottom = row + 1

    const { steps, cover, margin } = this.#stamps
    const picture = this.#picture
    const size = Math.min(WHOLE, Math.max(0, d.size[dot] ?? 0))
    const strength = Math.min(1, Math.max(0, d.strength[dot] ?? 0))
    const through = picture ? (d.picture[dot] ?? 0) : 0
    // The picture itself has no grain, or it would not look like itself.
    const grain = (1 - (d.grain[dot] ?? 0)) * (this.#options.grain ?? GRAIN) * (1 - through)
    const light = (strength * (1 - grain) * 256) | 0
    const color = d.color[dot] ?? 0
    const step = Math.round((size / WHOLE) * steps)
    // Only the middle of the cell, as far as the dot reaches now or did before.
    const skip = Math.min(margin[step] ?? 0, d.margin[dot] ?? 0)
    d.margin[dot] = margin[step] ?? 0
    const end = pitch - skip
    const first = step * pitch * pitch
    const corner = row * pitch * width + column * pitch
    for (let y = skip; y < end; y++) {
      const from = first + y * pitch
      const to = corner + y * width
      if (!picture || through === 0) {
        for (let x = skip; x < end; x++)
          pixels[to + x] = ((((cover[from + x] ?? 0) * light) >> 8) << 24) | color
        continue
      }
      for (let x = skip; x < end; x++) {
        const alpha = ((cover[from + x] ?? 0) * light) >> 8
        pixels[to + x] = (alpha << 24) | mix(color, picture[to + x] ?? 0, through)
      }
    }
  }
}
