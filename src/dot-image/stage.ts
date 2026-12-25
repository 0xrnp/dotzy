import { DotBoard, type Move, PICTURE, rgb, WHOLE } from '../dot-board'
import { smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { coverOf, ownColor, type Sample, sample, sizeOf, stretch } from './sample'

/** Pixels between two dots, at the least. Closer ones are a grey haze on a phone. */
const CLOSEST = 3.5

const ARRIVE: Move = { seconds: 0.6, ease: 'pop', swell: 0.12 }
/** Seconds the wave takes from one corner to the other. */
const CROSSING = 0.9
const OPEN: Move = { seconds: 0.22, ease: 'settle' }
const CLOSE: Move = { seconds: 0.55, ease: 'settle' }
const TURN: Move = { seconds: 0.4, ease: 'glide' }
const TURNING = 0.55

export interface Look {
  columns: number
  color: Tone | 'own'
}

type Spot = readonly [column: number, row: number]

/** Draws an `<img>` as dots over it. */
export class ImageStage {
  readonly #image: HTMLImageElement
  readonly #board: DotBoard
  #source = ''
  #look: Look
  #sample: Sample | null = null
  /** The size and the tone of every dot at rest. */
  #sizes = new Float32Array(0)
  #tones = new Uint32Array(0)
  /** What to begin with: from nothing, from the whole picture, or it is there already. */
  #start: 'empty' | 'picture' | 'there'
  #pointer: { x: number; y: number } | null = null
  #moved = false
  /** Dots that show the picture around the pointer. */
  #open = new Uint8Array(0)
  #whole = false

  constructor(
    canvas: HTMLCanvasElement,
    image: HTMLImageElement,
    { look, motion, wasThere }: { look: Look; motion: Motion; wasThere: boolean },
  ) {
    this.#image = image
    this.#look = look
    this.#start = wasThere ? 'picture' : 'empty'
    this.#board = new DotBoard(canvas, {
      columns: 1,
      rows: 1,
      gap: 1,
      motion,
      grain: 0.1,
      onStep: () => this.#step(),
      onScreen: () => this.draw(this.#look, this.#whole),
    })
  }

  /** Reads the picture again. False when the browser does not allow it. */
  draw(look: Look, whole: boolean): boolean {
    this.#look = look
    const { clientWidth, clientHeight, naturalWidth, naturalHeight } = this.#image
    if (clientWidth === 0 || clientHeight === 0 || naturalWidth === 0) return true
    this.#cover()
    // Whole pixels of the screen, and then as many dots as fit.
    const screen = Math.min(3, devicePixelRatio || 1)
    const wanted = Math.max(CLOSEST, clientWidth / look.columns)
    const gap = Math.max(1, Math.floor(wanted * screen)) / screen
    const columns = Math.max(1, Math.floor(clientWidth / gap + 0.01))
    const rows = Math.max(1, Math.floor(clientHeight / gap + 0.01))
    this.#open = new Uint8Array(columns * rows)
    this.#board.update({ columns, rows, gap })

    const [width, height] = this.#board.pixels
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
    if (!pen) return false
    pen.canvas.width = width
    pen.canvas.height = height
    const style = getComputedStyle(this.#image)
    pen.fillStyle = style.getPropertyValue('--dz-ground')
    pen.fillRect(0, 0, width, height)
    const part =
      style.objectFit === 'cover'
        ? coverOf(naturalWidth, naturalHeight, clientWidth, clientHeight)
        : ([0, 0, naturalWidth, naturalHeight] satisfies ReturnType<typeof coverOf>)
    try {
      pen.drawImage(this.#image, ...part, 0, 0, width, height)
      const { data } = pen.getImageData(0, 0, width, height)
      this.#sample = sample(data, columns, rows, width / columns)
      this.#board.setPicture(new Uint32Array(data.buffer))
    } catch {
      // It is from another address, which keeps its pixels to itself.
      return false
    }
    const { currentSrc } = this.#image
    // Another picture comes in a wave too, out of the dots of the last one.
    if (this.#source && this.#source !== currentSrc) this.#start = 'empty'
    this.#source = currentSrc
    this.#whole = whole
    this.#tint()
    if (this.#start === 'picture') {
      // The dots take the place of the `<img>` now, so they begin as the same picture.
      const { size, strength, tone } = this.#board.next
      size.fill(WHOLE)
      strength.fill(1)
      tone.fill(PICTURE)
    } else this.#rest()
    if (this.#start !== 'empty') {
      this.#board.go()
      this.#board.settle()
    }
    if (this.#start !== 'there') this.#board.whenSeen(() => this.#arrive())
    // All dots are at rest now, also those around the pointer.
    this.#moved = this.#pointer !== null
    return true
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  setMotion(motion: Motion): void {
    this.#board.update({ motion })
  }

  /** Lets the picture through around a place on the screen. */
  point(at: { x: number; y: number } | null): void {
    this.#pointer = at
    this.#moved = true
    this.#board.wake()
  }

  /** Shows the whole picture or the dots again, from the place of the press outwards. */
  turn(whole: boolean, from: { x: number; y: number } | null): void {
    if (whole === this.#whole) return
    this.#whole = whole
    const { columns, rows, next } = this.#board
    const [x, y] = from ? this.#board.locate(from.x, from.y) : [columns / 2, rows / 2]
    const speed = Math.hypot(Math.max(x, columns - x), Math.max(y, rows - y)) / TURNING
    this.#open.fill(0)
    this.#rest()
    for (let dot = 0; dot < next.delay.length; dot++) {
      const column = dot % columns
      next.delay[dot] = Math.hypot(column - x, (dot - column) / columns - y) / speed
    }
    this.#board.go(TURN)
    next.delay.fill(0)
  }

  destroy(): void {
    this.#board.destroy()
  }

  /** Says where the picture is, which can be smaller than the box around it and anywhere in it. */
  #cover(): void {
    const { offsetLeft, offsetTop, clientLeft, clientTop, clientWidth, clientHeight } = this.#image
    const box = this.#image.parentElement?.style
    box?.setProperty('--dz-picture-left', `${offsetLeft + clientLeft}px`)
    box?.setProperty('--dz-picture-top', `${offsetTop + clientTop}px`)
    box?.setProperty('--dz-picture-width', `${clientWidth}px`)
    box?.setProperty('--dz-picture-height', `${clientHeight}px`)
  }

  /** Finds the size and the tone of every dot, which depend on the theme. */
  #tint(): void {
    if (!this.#sample) return
    const { color } = this.#sample
    const own = this.#look.color === 'own'
    const board = this.#board
    const ink = own ? 'ink' : this.#look.color
    const onDark = board.lightness(ink) >= board.lightness('ground')
    let { light } = this.#sample
    this.#tones = new Uint32Array(light.length).fill(board.tone(ink))
    if (!own) light = stretch(light)
    else {
      light = light.map((_, dot) => {
        const at = dot * 3
        const parts = [color[at] ?? 0, color[at + 1] ?? 0, color[at + 2] ?? 0] as const
        const { light, full } = ownColor(parts, onDark)
        this.#tones[dot] = rgb(...full)
        return light
      })
    }
    this.#sizes = light.map((n) => sizeOf(n, onDark))
  }

  /** Writes what every dot is while nobody points at it. */
  #rest(): void {
    const { size, strength, tone } = this.#board.next
    strength.fill(1)
    if (this.#whole) {
      size.fill(WHOLE)
      tone.fill(PICTURE)
      return
    }
    size.set(this.#sizes)
    tone.set(this.#tones)
  }

  #step(): boolean {
    if (this.#moved && this.#start === 'there') {
      this.#moved = false
      this.#window()
    }
    return false
  }

  #arrive(): void {
    const board = this.#board
    this.#start = 'there'
    this.#rest()
    const { columns, rows, next } = board
    const { delay } = next
    const speed = (columns + rows) / CROSSING
    for (let dot = 0; dot < delay.length; dot++) {
      const column = dot % columns
      delay[dot] = (column + (dot - column) / columns) / speed
    }
    board.go(ARRIVE)
    delay.fill(0)
  }

  #window(): void {
    if (this.#whole) return
    const board = this.#board
    const { columns, rows, next } = board
    const at: Spot | null = this.#pointer ? board.locate(this.#pointer.x, this.#pointer.y) : null
    const reach = Math.max(5, Math.min(columns, rows) * 0.26)
    let closing = false
    for (let dot = 0; dot < this.#open.length; dot++) {
      const column = dot % columns
      const row = (dot - column) / columns
      const far = at ? Math.hypot(column - at[0], row - at[1]) / reach : 1
      const rest = this.#sizes[dot] ?? 0
      if (far >= 1) {
        if (this.#open[dot] === 0) continue
        this.#open[dot] = 0
        next.size[dot] = rest
        next.tone[dot] = this.#tones[dot] ?? 0
        closing = true
      }
    }
    if (closing) board.go(CLOSE)
    if (!at) return
    for (let dot = 0; dot < this.#open.length; dot++) {
      const column = dot % columns
      const row = (dot - column) / columns
      const far = Math.hypot(column - at[0], row - at[1]) / reach
      if (far >= 1) continue
      this.#open[dot] = 1
      const edge = Math.max(0.55, this.#sizes[dot] ?? 0)
      next.size[dot] = edge + (WHOLE - edge) * smooth((1 - far) / 0.55)
      next.tone[dot] = PICTURE
    }
    board.go(OPEN)
  }
}
