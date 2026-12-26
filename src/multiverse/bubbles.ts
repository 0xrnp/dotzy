import type { Pen } from '../dot-morph/scene'
import { within } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { BLUE, GOLD, GREEN, ROSE, Space, VIOLET } from '../space/space'
import { KINDS, LAWS, type UniverseKind } from './laws'

const COLORS: readonly Tone[] = [GOLD, BLUE, VIOLET, GREEN, ROSE]
/** How much of the picture the bubbles fill. */
const FULL = 0.52
const GAP = 0.03
/** The same, under a bubble that has its name there. */
const NAMED_GAP = 0.085
/** Dots of one that is open. */
const MOST_DOTS = 4200

export interface Universe {
  id: string
  color?: Tone | undefined
  size?: number | undefined
  kind?: UniverseKind | undefined
}
export interface BubblesLook {
  speed: number
  universes: readonly Universe[]
  /** Whether their names are written under them. */
  named: boolean
  /** Which one somebody is in. */
  open: number | null
  /** Which one is pointed at or has the focus. */
  found: number | null
  /** What is open makes room for its text. */
  aside: boolean
  /** Told where each one is, in every frame: its place in the list, its middle and its radius. */
  onPlace: (at: number, x: number, y: number, radius: number) => void
}

interface Bubble {
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  seed: number
  /** From 0 to 1, how much it is pointed at. */
  on: number
}

/** Universes as bubbles that float, and one of them that somebody is in. */
export class Bubbles extends Space {
  #look: BubblesLook | null = null
  #bubbles: Bubble[] = []
  /** From 0, outside, to 1, all the way in. */
  #zoom = 0
  #aside = 0
  /** The one that is open, or was the last. */
  #last = 0
  #placed = false

  constructor(still = false) {
    super(still, 0, 0, 5)
  }

  show(look: BubblesLook): void {
    const before = this.#look?.universes
    this.#look = look
    this.speed = look.speed
    if (look.open !== null) this.#last = look.open
    if (before === look.universes) return
    this.paint(['ink', ...look.universes.map(({ color }, i) => color ?? this.#color(i))])
    const old = new Map(before?.map(({ id }, i) => [id, this.#bubbles[i]]))
    this.#bubbles = look.universes.map(({ id, size }, i) => {
      // Those that stay on the page stay where they are.
      const radius = (0.14 + 0.13 * noise(i * 5.3 + 2)) * within(size, 0.5, 3, 1)
      const far = 0.33 * Math.sqrt(i)
      const place = { x: Math.cos(i * 2.4) * far * 1.4, y: Math.sin(i * 2.4) * far * 0.9 }
      const made = { ...place, vx: 0, vy: 0, seed: i * 13.7, on: 0 }
      return { ...(old.get(id) ?? made), radius }
    })
    this.#placed = false
    this.#spread()
  }

  #color(i: number): Tone {
    return COLORS[i % COLORS.length] ?? 'ink'
  }

  override fit(width: number, height: number): void {
    super.fit(width, height)
    this.#placed = false
    this.#spread()
  }

  /** Lets them find their places before anybody sees them. */
  #spread(): void {
    if (this.#placed || this.width === 0) return
    this.#placed = true
    const area = this.#bubbles.reduce((sum, { radius }) => sum + Math.PI * radius ** 2, 0.4)
    this.size = Math.min(
      Math.sqrt((FULL * this.width * this.height) / area),
      Math.min(this.width, this.height) * 1.1,
    )
    for (let i = 0; i < 260; i++) this.#push(1 / 30, false)
  }

  press(): void {}

  protected move(dt: number): void {
    this.#push(dt, true)
  }

  protected settle(): void {}

  override step(dt: number, motion: Motion): boolean {
    const look = this.#look
    // What somebody does moves at its own pace, and not at that of the universes.
    const share = (pace: number) => (motion === 'lively' ? 1 - Math.exp(-dt * pace) : 1)
    this.#zoom += ((look?.open == null ? 0 : 1) - this.#zoom) * share(3.2)
    this.#aside += ((look?.aside ? 1 : 0) - this.#aside) * share(3.2)
    this.#bubbles.forEach((bubble, i) => {
      bubble.on += ((look?.found === i ? 1 : 0) - bubble.on) * share(8)
    })
    return super.step(dt, motion)
  }

  #push(dt: number, floats: boolean): void {
    const [wide, tall] = [this.width / this.size / 2, this.height / this.size / 2]
    const all = this.#bubbles
    all.forEach((bubble, i) => {
      const wander = floats ? 0.05 : 0
      bubble.vx += (-bubble.x * 0.1 + Math.sin(this.time * 0.31 + bubble.seed) * wander) * dt
      bubble.vy += (-bubble.y * 0.22 + Math.cos(this.time * 0.27 + bubble.seed * 2) * wander) * dt
      for (let k = 0; k < all.length; k++) {
        const other = all[k]
        if (!other || k === i) continue
        const [dx, dy] = [bubble.x - other.x, bubble.y - other.y]
        const far = Math.hypot(dx, dy) || 0.01
        // Beside each other they may be closer than one above the other.
        const steep = Math.abs(dy) / far
        const gap = this.#look?.named ? GAP + (NAMED_GAP - GAP) * steep : GAP
        const over = bubble.radius + other.radius + gap - far
        if (over <= 0) continue
        bubble.vx += (dx / far) * over * 9 * dt
        bubble.vy += (dy / far) * over * 9 * dt
      }
      const drag = Math.exp(-dt * 0.9)
      bubble.vx *= drag
      bubble.vy *= drag
      const [right, low] = [
        Math.max(0, wide - bubble.radius - 0.02),
        Math.max(0, tall - bubble.radius - 0.02),
      ]
      bubble.x = Math.min(right, Math.max(-right, bubble.x + bubble.vx * dt))
      bubble.y = Math.min(low, Math.max(-low, bubble.y + bubble.vy * dt))
    })
  }

  draw(pen: Pen): void {
    this.aim()
    const zoom = this.#zoom < 0.002 ? 0 : smooth(this.#zoom)
    if (zoom < 0.98) this.sky(pen, 0, 1 - zoom)
    const look = this.#look
    if (!look) return
    const { width, height, grain } = this
    // The text lies beside it, or under it where there is no room.
    const narrow = width < 560
    const aside = smooth(this.#aside)
    const middle = width * (0.5 + (narrow ? 0 : 0.17) * aside)
    const higher = narrow ? height * 0.2 * aside * zoom : 0
    const full = Math.min(width, height) * 0.46
    const beside = narrow ? Math.min(width, height) * 0.28 : Math.min(full, width * 0.31)
    const wide = full + (beside - full) * aside
    const entered = this.#bubbles[this.#last]
    const scale = this.size * (1 + zoom * 2.4)
    this.#bubbles.forEach((bubble, i) => {
      const isOpen = bubble === entered && zoom > 0
      const [dx, dy] = [bubble.x - (entered?.x ?? 0) * zoom, bubble.y - (entered?.y ?? 0) * zoom]
      let x = width / 2 + (middle - width / 2) * zoom + dx * scale
      let y = height / 2 - higher + dy * scale
      let radius = bubble.radius * this.size * (1 + 0.05 * bubble.on)
      if (isOpen) radius += (wide - radius) * zoom
      else if (zoom > 0 && entered) {
        // The others make way.
        const far = Math.hypot(bubble.x - entered.x, bubble.y - entered.y) || 1
        x += ((bubble.x - entered.x) / far) * zoom * this.size * 1.4
        y += ((bubble.y - entered.y) / far) * zoom * this.size * 1.4
        radius *= 1 + zoom
      }
      look.onPlace(i, x, y, radius)
      const fade = isOpen ? 1 : (1 - zoom) ** 1.5
      if (fade < 0.04 || x + radius < 0 || x - radius > width) return
      const tone = i + 1
      this.#skin(pen, bubble, x, y, radius, fade, tone)
      const count = Math.min(MOST_DOTS, Math.round(70 + radius * radius * 0.085))
      const law = LAWS[look.universes[i]?.kind ?? KINDS[i % KINDS.length] ?? 'spiral']
      const inner = radius * 0.86
      const time = this.time * (1 + 0.6 * bubble.on) + bubble.seed
      law(
        (px, py, size, light, bright) =>
          pen.dot(x + px * inner, y + py * inner, grain * size, light * fade, bright ? 0 : tone),
        this.still ? count / 2 : count,
        time,
        bubble.seed,
      )
    })
  }

  /** Thick where the light falls on it, as on a soap bubble, and it trembles. */
  #skin(
    pen: Pen,
    { seed, on }: Bubble,
    x: number,
    y: number,
    radius: number,
    fade: number,
    tone: number,
  ): void {
    const { time, grain } = this
    const count = Math.round(radius * (this.still ? 1.2 : 2.1))
    for (let i = 0; i < count; i++) {
      const angle = (i / count) * Math.PI * 2 + time * 0.05
      const wave =
        1 +
        (0.018 + 0.014 * on) * Math.sin(angle * 3 + time * 1.3 + seed) +
        0.012 * Math.sin(angle * 5 - time)
      const shine = Math.min(1, 0.35 + 0.65 * smooth(Math.cos(angle + 2.2) * 0.9) + 0.45 * on)
      pen.dot(
        x + Math.cos(angle) * radius * wave,
        y + Math.sin(angle) * radius * wave,
        grain * (0.6 + 0.7 * shine),
        fade * (0.3 + 0.7 * shine),
        tone,
      )
    }
  }
}
