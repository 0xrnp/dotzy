import { ringLift } from '../dot-field/pattern'
import { Turn } from '../dot-globe/turn'
import { type Pen, Pointer, type Scene, type Spot, within } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'

/** How it is seen at first: from above, and leaning to one side. */
const FIRST = { yaw: 0.5, pitch: 0.8 }
const ROLL = -0.3
/** From nearly the edge of the disc to right above it. */
const LIMITS = [0.16, 1.5] as const
/** How strongly what is near is larger than what is far. */
const DEPTH = 3.6

const MOST_ARMS = 6
const MOST_SPEED = 20
/** All dots together. A phone still draws that many sixty times a second. */
const MOST = 7600
/** Of a page with more stars than this only the first are drawn. */
export const MOST_STARS = 4000
/** Pixels of the box for one dot. */
const ROOM = 62

/**
 * The way of a star is not a circle but swells once for every arm, and further out it swells
 * later. Where the ways come close to each other the stars are crowded, and that is an arm: so the
 * arms last for ever, although every star runs through them at a pace of its own.
 */
const SWELL = 0.7
/** The angle between an arm and a circle, as its cotangent. */
const WIND = 3.7
/** Radians a second, for the arms and for a star half way out. */
const PACE = 0.05
const RUN = 0.034

const INK = 0
const CORE = 1
const YOUNG = 2
/** The colours of the page's own stars follow after these. */
const OWN = 3

/** Pixels around a press or a pointer that still mean a star. */
const REACH = 18
const MOST_WAVES = 3

export interface GalaxyLook {
  arms: number
  speed: number
  core: Tone
  young: Tone
  stars: readonly { size: number; color: Tone | undefined }[]
  /** Which of `stars` is shown with its name. */
  found: number | null
  /** Somebody reads about a star, or looks for one, so it stands. */
  attended: boolean
}

interface Wave extends Spot {
  age: number
}

/** How far the round middle goes, in shares of the whole, and pixels between two dots of it. */
const BULGE = 0.19
const BULGE_GAP = 6.4

const EACH = 6
// What is known of a dot, one after another in one long array.
const FAR = 0
const ANGLE = 1
const HIGH = 2
const SIZE = 3
const SEED = 4
const TONE = 5

/** Even chance in, and a bell curve out. */
const bell = (i: number) => noise(i * 1.13) + noise(i * 2.71) + noise(i * 4.37) - 1.5

/** A spiral galaxy made of dots, and stars of a page in it. */
export class Galaxy implements Scene {
  tones: readonly Tone[] = ['ink', 'ink', 'ink']
  readonly turn = new Turn(FIRST.yaw, FIRST.pitch, LIMITS)
  readonly pointer = new Pointer()
  /** Told where the star with a name is, in every frame. */
  onPlace: ((x: number, y: number, radius: number) => void) | null = null
  #look: GalaxyLook | null = null
  #dots = new Float32Array(0)
  /** Where the stars of the page are seen: x, y and radius. */
  #seen = new Float32Array(0)
  #width = 0
  #height = 0
  #time = 0
  #pace = 1
  #waves: Wave[] = []

  show(look: GalaxyLook): void {
    const old = this.#look
    this.#look = look
    if (old?.stars !== look.stars || old.core !== look.core || old.young !== look.young) {
      const known = new Map<Tone, number>()
      for (const { color } of look.stars)
        if (color !== undefined && !known.has(color)) known.set(color, OWN + known.size)
      this.tones = ['ink', look.core, look.young, ...known.keys()]
    }
    if (old?.stars !== look.stars) this.#fill()
  }

  fit(width: number, height: number): void {
    this.#width = width
    this.#height = height
    this.#fill()
  }

  /** Pixels for a turn of one radian. */
  get radius(): number {
    return this.#place().radius
  }

  /** As large as the room allows. What is near is larger, so the middle is above that of the box. */
  #place(): Spot & { radius: number } {
    const [up, away] = [Math.sin(this.turn.pitch), Math.cos(this.turn.pitch)]
    const over = (up * DEPTH) / (DEPTH + away)
    const under = (up * DEPTH) / (DEPTH - away)
    const flat = (over + under) / 2
    const [sin, cos] = [Math.sin(ROLL), Math.cos(ROLL)]
    const wide = Math.hypot(cos * 1.03, flat * sin)
    const tall = Math.hypot(sin * 1.03, flat * cos)
    const radius = Math.min((this.#width * 0.47) / wide, (this.#height * 0.47) / tall)
    const down = ((under - over) / 2) * radius
    return { x: this.#width / 2 + down * sin, y: this.#height / 2 - down * cos, radius }
  }

  press(at: Spot): void {
    this.#waves = [...this.#waves.slice(1 - MOST_WAVES), { ...at, age: 0 }]
  }

  /** The star of the page that is nearest to a place. */
  at({ x, y }: Spot): number | null {
    let nearest: number | null = null
    let least = REACH
    for (let i = 0; i * 3 < this.#seen.length; i++) {
      const far = Math.hypot((this.#seen[i * 3] ?? 0) - x, (this.#seen[i * 3 + 1] ?? 0) - y)
      // What is under the pointer counts more than what is near it.
      const away = far - (this.#seen[i * 3 + 2] ?? 0)
      if (away < least) [nearest, least] = [i, away]
    }
    return nearest
  }

  step(dt: number, motion: Motion): boolean {
    const off = motion === 'off'
    const speed = motion === 'lively' ? within(this.#look?.speed, 0, MOST_SPEED, 1) : 0
    const pace = this.#look?.attended ? 0 : 1
    this.#pace += (pace - this.#pace) * (1 - Math.exp(-dt * 4))
    if (Math.abs(pace - this.#pace) < 0.004) this.#pace = pace
    this.#time += dt * speed * this.#pace
    for (const wave of this.#waves) wave.age += dt * 0.62
    this.#waves = off ? [] : this.#waves.filter(({ age }) => age < 1.5)
    const turned = this.turn.step(dt, motion)
    const follows = this.pointer.step(dt, off)
    const runs = speed > 0 && (pace > 0 || this.#pace > 0)
    return runs || turned || follows || this.#waves.length > 0
  }

  /** Gives every dot its way around the middle. */
  #fill(): void {
    const stars = this.#look?.stars ?? []
    const own = Math.min(MOST_STARS, stars.length)
    if (this.#width === 0) return
    const room = Math.min(MOST, Math.max(2600, (this.#width * this.#height) / ROOM))
    const count = own + Math.round(Math.max(room * 0.45, room - own))
    const dots = new Float32Array(count * EACH)
    this.#seen = new Float32Array(own * 3)
    for (let i = 0; i < count; i++) {
      const at = i * EACH
      const star = i < own ? stars[i] : undefined
      const n = i - own
      dots[at + SEED] = noise(i * 7.7 + 3)
      if (star) {
        // From the middle outwards, in the order of the page, and as crowded everywhere.
        dots[at + FAR] = 0.17 + 0.79 * Math.sqrt((i + 0.5) / own)
        dots[at + ANGLE] = i * 2.39996
        dots[at + HIGH] = bell(i) * 0.012
        dots[at + SIZE] = (own > 900 ? 0.8 : 1.15) * Math.sqrt(within(star.size, 0.2, 12, 1))
        dots[at + TONE] =
          star.color === undefined ? INK : Math.max(0, this.tones.indexOf(star.color, OWN))
        continue
      }
      // Steps that are irrational parts of the whole are even, but have no rows.
      const share = (0.5 + n * 0.7548776662 + noise(n * 1.37) * 0.02) % 1
      dots[at + FAR] = 0.1 + 0.95 * share ** 0.7
      dots[at + ANGLE] = ((n * 0.569840291 + noise(n * 2.93) * 0.02) % 1) * 2 * Math.PI
      dots[at + HIGH] = bell(n) * 0.016
      dots[at + SIZE] = 0.5 + 0.8 * noise(n * 6.1) ** 3
      dots[at + TONE] =
        noise(n * 9.7) < 0.12 ? YOUNG : share < 0.34 * noise(n * 4.1) ** 1.6 ? CORE : INK
    }
    this.#dots = dots
  }

  draw(pen: Pen): void {
    const dots = this.#dots
    const look = this.#look
    if (!look) return
    const { yaw, pitch } = this.turn
    const { x: middleX, y: middleY, radius } = this.#place()
    const [sinPitch, cosPitch] = [Math.sin(pitch), Math.cos(pitch)]
    const [sinRoll, cosRoll] = [Math.sin(ROLL), Math.cos(ROLL)]
    const arms = Math.round(within(look.arms, 1, MOST_ARMS, 2))
    const wind = arms * WIND
    const swell = SWELL / wind
    const pattern = this.#time * PACE
    const own = this.#seen.length / 3
    // Dots grow with the galaxy, but by less.
    const grain = Math.min(1.75, Math.max(0.72, Math.sqrt(radius / 300)))
    const { x: atX, y: atY, on } = this.pointer
    let placed: Spot & { radius: number } = { x: 0, y: 0, radius: 0 }

    for (let i = 0, at = 0; at < dots.length; i++, at += EACH) {
      const far = dots[at + FAR] ?? 0
      const seed = dots[at + SEED] ?? 0
      const size = dots[at + SIZE] ?? 0
      let tone = dots[at + TONE] ?? 0
      const angle = (dots[at + ANGLE] ?? 0) + (this.#time * RUN) / Math.max(0.16, far)
      // Each star is a little early or late, so that an arm has soft sides.
      const wave = arms * (angle - pattern) + wind * Math.log(far) + (seed - 0.5) * 1.5
      const crest = Math.sin(wave)
      const way = far * (1 + swell * Math.cos(wave))
      const turned = angle - yaw
      const across = way * Math.sin(turned)
      const along = way * Math.cos(turned)
      let high = dots[at + HIGH] ?? 0

      const z = high * sinPitch + along * cosPitch
      const near = DEPTH / (DEPTH - z)
      let flatX = across * near
      let flatY = (along * sinPitch - high * cosPitch) * near
      let x = middleX + (flatX * cosRoll - flatY * sinRoll) * radius
      let y = middleY + (flatX * sinRoll + flatY * cosRoll) * radius

      let lift = 0
      for (const { x: waveX, y: waveY, age } of this.#waves) {
        // A ring in the plane of the galaxy, so it is seen as flat as the galaxy is.
        const dx = x - waveX
        const dy = y - waveY
        const flat = (dy * cosRoll - dx * sinRoll) / Math.max(0.35, sinPitch)
        lift = Math.max(lift, ringLift(Math.hypot(dx * cosRoll + dy * sinRoll, flat), age))
      }
      if (lift > 0) {
        high += lift * 0.07
        flatX = across * near
        flatY = (along * sinPitch - high * cosPitch) * near
        x = middleX + (flatX * cosRoll - flatY * sinRoll) * radius
        y = middleY + (flatX * sinRoll + flatY * cosRoll) * radius
      }
      let close = 0
      if (on > 0) {
        const away = Math.hypot(x - atX, y - atY)
        if (away < 95) close = smooth(1 - away / 95) * on
      }

      // In an arm there are more stars, and brighter ones.
      const arm = smooth(0.42 + 0.58 * crest)
      const edge = smooth((1.04 - far) * 5)
      const twinkle = 0.86 + 0.14 * Math.sin(this.#time * (0.7 + seed) + seed * 40)
      if (i < own) {
        const wide = Math.max(1.05, size * 1.45 * grain) * near * (1 + 0.35 * (lift + close))
        this.#seen[i * 3] = x
        this.#seen[i * 3 + 1] = y
        this.#seen[i * 3 + 2] = wide
        const named = i === look.found
        if (named) placed = { x, y, radius: wide }
        pen.dot(x, y, named ? wide * 1.3 : wide, named ? 1 : 0.62 + 0.3 * arm + 0.2 * close, tone)
        continue
      }
      let strength: number
      let wide = size * grain * near
      if (tone === YOUNG) {
        // They are born in an arm, and do not live long enough to leave it.
        const born = smooth((crest - 0.35) * 2.2)
        if (born < 0.02) tone = INK
        strength = (0.2 + 0.75 * born) * edge * twinkle
        wide *= 1 + 0.75 * born * seed
      } else {
        strength = (0.27 + 0.57 * arm + 0.14 * (1 - far)) * edge * twinkle
        wide *= 0.92 + 0.48 * arm
      }
      const up = Math.max(lift, close * 0.6)
      pen.dot(x, y, wide * (1 + up * 0.5), strength + up * 0.45, tone)
    }
    this.#bulge(pen, middleX, middleY, radius)
    if (look.found !== null && look.found < own) this.onPlace?.(placed.x, placed.y, placed.radius)
  }

  /** The middle: an even field of dots, the larger the nearer they are to the heart. */
  #bulge(pen: Pen, middleX: number, middleY: number, radius: number): void {
    const size = radius * BULGE
    const gap = Math.min(BULGE_GAP, Math.max(3.4, size * 0.1))
    const count = Math.round((Math.PI * size * size) / gap ** 2)
    // It is a ball that is a little flat, so it is never seen as flat as the disc.
    const flat = 0.66 + 0.34 * Math.sin(this.turn.pitch)
    const [sinRoll, cosRoll] = [Math.sin(ROLL), Math.cos(ROLL)]
    const turned = this.#time * RUN * 2.4 - this.turn.yaw
    for (let i = 0; i < count; i++) {
      const share = Math.sqrt((i + 0.5) / count)
      const angle = i * 2.399963 + turned
      const across = Math.sin(angle) * share * size
      const down = Math.cos(angle) * share * size * flat
      const x = middleX + across * cosRoll - down * sinRoll
      const y = middleY + across * sinRoll + down * cosRoll
      const breath = 0.5 + 0.5 * Math.sin(this.#time * 0.9 - share * 7 + noise(i) * 1.2)
      const light = (1 - share) ** 1.25
      pen.dot(
        x,
        y,
        gap * (0.1 + 0.34 * light + 0.035 * breath * (1 - share)),
        Math.min(1, 0.2 + 1.25 * light) * (0.88 + 0.12 * breath),
        CORE,
      )
    }
  }
}
