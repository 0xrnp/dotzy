import type { Pen, Scene } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import type { Ghost } from './ghost'

/** Pixels in front of the edge in which dots are on their way. */
const FLIGHT = 260
/** Pixels behind it until the dot has given its place to what is there. */
const REST = 70
/** Columns and rows of dots in the edge of the mask. */
const COLUMNS = 16
const ROWS = 12

/**
 * Brings the dots of a box to their places in a wave, and opens the mask of the box behind them.
 * The same the other way round takes it apart.
 */
export class Gather implements Scene {
  readonly tones: readonly Tone[]
  readonly #ghost: Ghost
  readonly #rtl: boolean
  readonly #open: (style: MaskStyle | null) => void
  readonly #end: (shown: boolean) => void
  #width = 0
  #height = 0
  /** Where the edge is, from 0 to 1. */
  #at: number
  #goal: number
  #ended = false

  constructor(
    ghost: Ghost,
    {
      from,
      to,
      rtl,
      open,
      end,
    }: {
      from: number
      to: number
      rtl: boolean
      open: (style: MaskStyle | null) => void
      end: (shown: boolean) => void
    },
  ) {
    this.#ghost = ghost
    this.tones = ghost.tones
    this.#at = from
    this.#goal = to
    this.#rtl = rtl
    this.#open = open
    this.#end = end
  }

  get at(): number {
    return this.#at
  }

  /** Goes there from where it is, also in the middle of the way. */
  to(goal: number): void {
    this.#goal = goal
    this.#ended = false
  }

  fit(width: number, height: number): void {
    // What is in the box is elsewhere now, so its dots are of no use any more.
    if (this.#width > 0 && (width !== this.#width || height !== this.#height)) this.#at = this.#goal
    this.#width = width
    this.#height = height
  }

  /** Pixels that the edge goes, and where it is. */
  get #way(): number {
    return this.#width + FLIGHT + REST + COLUMNS * this.#ghost.gap
  }
  get #front(): number {
    return this.#at * this.#way - FLIGHT
  }

  step(dt: number, motion: Motion): boolean {
    const seconds = Math.min(1.9, 0.95 + this.#width / 1500)
    const way = this.#goal - this.#at
    const goes = motion === 'off' ? 1 : dt / seconds
    this.#at += Math.sign(way) * Math.min(Math.abs(way), goes)
    if (this.#at === this.#goal) {
      if (this.#ended) return false
      this.#ended = true
      this.#open(null)
      this.#end(this.#goal === 1)
      return false
    }
    this.#open(maskOf(this.#front, this.#ghost.gap, this.#rtl))
    return true
  }

  draw(pen: Pen): void {
    const { x, y, radius, tone, gap } = this.#ghost
    const front = this.#front
    const edge = COLUMNS * gap
    if (this.#at === this.#goal) return
    for (let i = 0; i < x.length; i++) {
      const toX = x[i] ?? 0
      const toY = y[i] ?? 0
      const seed = noise(i * 1.7)
      // How far the edge still is, for a dot that is a little early or late.
      const ahead = (this.#rtl ? this.#width - toX : toX) - front + (seed - 0.5) * 70
      if (ahead > FLIGHT || ahead < -REST - edge) continue
      const share = smooth(1 - Math.max(0, ahead) / FLIGHT)
      const left = (1 - share) ** 2
      // Neighbours take a similar way, so they come in streams.
      const stream = Math.sin(toY * 0.021 + toX * 0.006)
      const away = (70 + 90 * seed) * left * (this.#rtl ? -1 : 1)
      const over = (stream * 74 + (seed - 0.5) * 62) * left
      // It fades when what it stands for has opened under it.
      const gone = smooth((-ahead - edge * 0.45) / REST)
      pen.dot(
        toX + away,
        toY + over,
        (radius[i] ?? 0) * (0.35 + 0.65 * share),
        smooth(share * 1.8) * (1 - gone),
        tone[i] ?? 0,
      )
    }
  }
}

export interface MaskStyle {
  image: string
  size: string
  position: string
  repeat: string
}

const edges = new Map<string, string>()

/** The edge of the mask: dots in a grid that get smaller the further out they are. */
function edgeOf(gap: number, rtl: boolean): string {
  const key = `${gap} ${rtl}`
  const known = edges.get(key)
  if (known) return known
  const [width, height] = [COLUMNS * gap, ROWS * gap]
  let dots = ''
  for (let row = 0; row < ROWS; row++)
    for (let column = 0; column < COLUMNS; column++) {
      const late = (noise(row * 3.7 + 1) - 0.5) * 6 + (noise(row * 9.1 + column) - 0.5) * 1.6
      // The largest ones touch across the corners, so nothing is left between them.
      const size = 0.74 * smooth((COLUMNS - 3.5 - column + late) / (COLUMNS - 5))
      if (size < 0.04) continue
      const x = (rtl ? COLUMNS - column - 0.5 : column + 0.5) * gap
      dots += `<circle cx='${x.toFixed(2)}' cy='${((row + 0.5) * gap).toFixed(2)}' r='${(size * gap).toFixed(2)}'/>`
    }
  const picture = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}'>${dots}</svg>`
  const made = `url("data:image/svg+xml,${encodeURIComponent(picture)}")`
  edges.set(key, made)
  return made
}

/**
 * Everything before the edge is open, and in the edge there are dots. It goes on by whole columns,
 * so that the dots seem to grow where they are.
 */
export function maskOf(front: number, gap: number, rtl: boolean): MaskStyle {
  const edge = COLUMNS * gap
  const open = Math.floor((front - edge * 0.2) / gap) * gap
  const side = rtl ? 'right' : 'left'
  return {
    image: `${edgeOf(gap, rtl)}, linear-gradient(#000 0 0)`,
    size: `${edge}px ${ROWS * gap}px, ${Math.max(0, open)}px 100%`,
    position: `${side} ${open}px top 0, ${side} 0 top 0`,
    repeat: 'repeat-y, no-repeat',
  }
}
