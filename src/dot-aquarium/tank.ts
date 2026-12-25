import { type Pen, Pointer, type Scene, type Spot } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { type DotAquariumKind, dotsOf, EYE, KINDS, kindOf, MARK } from './fish'

/** A fish as the page wants it. */
export interface Wanted {
  id: string
  kind: DotAquariumKind | undefined
  color: Tone | undefined
  size: number
}

export interface TankLook {
  /** Fish of the page, or `null` for those that live here anyway. */
  fish: readonly Wanted[] | null
  speed: number
}

interface Fish extends Spot {
  id: string
  kind: DotAquariumKind
  tone: number
  /** Pixels of its body, before it is near or far. */
  size: number
  /** From 0, far away, to 1. */
  near: number
  vx: number
  vy: number
  /** 1 when it is seen from the right side, and -1 from the left. In between it turns round. */
  face: number
  beat: number
  /** Grows for a moment when it has eaten. */
  glad: number
  seed: number
  dots: Float32Array
}

interface Crumb extends Spot {
  age: number
  seed: number
}

interface Bubble extends Spot {
  size: number
  age: number
  seed: number
}

const INK = 0
const PLANT = 1
const WATER = 2
const GROUND = 3
const CORAL = 4
const GOLD = 5
const BLUE = 6
/** The colours of the page follow after these. */
const OWN = 7
const TONES: readonly Tone[] = [
  'ink',
  'var(--dz-aquarium-plant)',
  'var(--dz-aquarium-water)',
  'ground',
  'var(--dz-aquarium-coral)',
  'var(--dz-aquarium-gold)',
  'var(--dz-aquarium-blue)',
]

/** Seconds that they have swum before anybody sees them. */
const SETTLED = 9
const MOST_CRUMBS = 42
const MOST_BUBBLES = 60
/** Seconds that food lies on the ground until it is gone. */
const STALE = 7
/** Pixels from which a fish sees food and the pointer. */
const SEES = 420
/** Pixels at which fish that are curious stop in front of the pointer. */
const POLITE = 74

/** Who lives here when the page brings nobody. */
function locals(wide: number): Wanted[] {
  const school = wide > 640 ? 21 : 11
  const some = (kind: DotAquariumKind, color: Tone, size: number, id: string): Wanted => ({
    id,
    kind,
    color,
    size,
  })
  return [
    ...Array.from({ length: school }, (_, i) =>
      some('small', TONES[BLUE] ?? 'ink', 0.85 + 0.3 * noise(i * 3.1), `s${i}`),
    ),
    some('angel', 'ink', 1.25, 'a1'),
    some('gold', TONES[CORAL] ?? 'ink', 1.25, 'g1'),
    some('gold', TONES[GOLD] ?? 'ink', 1, 'g2'),
    some('jelly', 'ink', 1.2, 'j1'),
    ...(wide > 640
      ? [
          some('angel', TONES[GOLD] ?? 'ink', 1, 'a2'),
          some('puffer', TONES[GOLD] ?? 'ink', 1.05, 'p1'),
          some('eel', TONES[PLANT] ?? 'ink', 1, 'e1'),
        ]
      : []),
  ]
}

/** Water with fish, plants and bubbles, made of dots. */
export class Tank implements Scene {
  tones: readonly Tone[] = TONES
  readonly pointer = new Pointer()
  /** Told in every frame where each fish is, with half of its height. */
  onPlace: ((id: string, x: number, y: number, half: number) => void) | null = null
  /** Told once all of a frame have their places. */
  onPlaced: (() => void) | null = null
  #look: TankLook = { fish: null, speed: 1 }
  #fish: Fish[] = []
  #crumbs: Crumb[] = []
  #bubbles: Bubble[] = []
  #width = 0
  #height = 0
  #time = 20
  #spring = 0

  show(look: TankLook): void {
    const old = this.#look
    this.#look = look
    if (old.fish !== look.fish) this.#stock()
  }

  fit(width: number, height: number): void {
    const [before, tall] = [this.#width, this.#height]
    this.#width = width
    this.#height = height
    if (before > 0)
      for (const fish of this.#fish) {
        fish.x *= width / before
        fish.y *= height / tall
      }
    this.#stock()
  }

  /** Lets some food fall from a place. */
  feed({ x, y }: Spot): void {
    const count = 6
    for (let i = 0; i < count; i++) {
      const seed = noise(this.#time * 3.1 + i * 7.7)
      this.#crumbs.push({ x: x + (seed - 0.5) * 34, y: y + (i - 3) * 4, age: 0, seed })
    }
    this.#crumbs = this.#crumbs.slice(-MOST_CRUMBS)
  }

  /** The fish at a place, the nearest to the eye first. */
  at({ x, y }: Spot): string | null {
    for (let i = this.#fish.length - 1; i >= 0; i--) {
      const fish = this.#fish[i]
      if (!fish) continue
      const [long, high] = [Math.max(16, this.#long(fish) * 0.62), Math.max(14, this.#half(fish))]
      if (Math.abs(fish.x - x) < long && Math.abs(fish.y - y) < high) return fish.id
    }
    return null
  }

  #long = ({ size, near }: Fish) => size * (0.62 + 0.46 * near)
  #half = (fish: Fish) => {
    const { body, fins } = KINDS[fish.kind]
    const fin = fins.reduce((most, { high }) => Math.max(most, high * 0.7), 0)
    return this.#long(fish) * (fish.kind === 'jelly' ? 0.5 : body(0.45) + fin * 0.6)
  }

  /** Puts in who is new and takes out who is gone. The others swim on. */
  #stock(): void {
    const [width, height] = [this.#width, this.#height]
    if (width === 0) return
    const first = this.#fish.length === 0
    const wanted = this.#look.fish ?? locals(width)
    const colors = new Map<Tone, number>(TONES.map((tone, i) => [tone, i]))
    for (const { color } of wanted)
      if (color !== undefined && !colors.has(color)) colors.set(color, colors.size)
    if (colors.size !== this.tones.length || colors.size > OWN) this.tones = [...colors.keys()]
    const known = new Map(this.#fish.map((fish) => [fish.id, fish]))
    const unit = Math.min(68, Math.max(34, Math.min(width * 0.085, height * 0.125)))
    this.#fish = wanted.map(({ id, kind: asked, color, size: own }, i) => {
      const kind = kindOf(asked)
      const size = unit * KINDS[kind].long * Math.min(2.4, Math.max(0.4, own))
      const near = noise(i * 5.3 + 0.7)
      const tone = color === undefined ? [CORAL, GOLD, BLUE, INK][i % 4] : colors.get(color)
      const old = known.get(id)
      const dots = dotsOf(kind, size * (0.62 + 0.46 * near))
      if (old?.kind === kind) return { ...old, tone: tone ?? INK, size, dots }
      const way = noise(i * 2.9) < 0.5 ? -1 : 1
      // A school begins together.
      const together = kind === 'small'
      return {
        id,
        kind,
        tone: tone ?? INK,
        size,
        near,
        x: width * (together ? 0.3 + 0.24 * noise(i * 1.3) : 0.12 + 0.76 * noise(i * 1.3 + 4)),
        y:
          height *
          (kind === 'eel'
            ? 0.82
            : together
              ? 0.3 + 0.22 * noise(i * 7.7)
              : 0.2 + 0.52 * noise(i * 7.7)),
        vx: KINDS[kind].speed * (together ? 1 : way),
        vy: 0,
        face: together ? 1 : way,
        beat: noise(i) * 6,
        glad: 0,
        seed: noise(i * 9.1 + 2),
        dots,
      }
    })
    // Those that are far away are behind the others.
    this.#fish.sort((a, b) => a.near - b.near)
    // They have been here for a while, so that they are not in a pile where nothing moves.
    if (first) for (let i = 0; i < SETTLED * 30; i++) this.#swim(1 / 30)
  }

  step(dt: number, motion: Motion): boolean {
    const speed = this.#look.speed
    const lively = motion === 'lively' && speed > 0
    const follows = this.pointer.step(dt, motion === 'off')
    if (!lively) {
      if (motion === 'off') this.#crumbs = []
      return follows
    }
    const goes = dt * speed
    this.#time += goes
    // Small steps, or a slow frame would throw the fish through the glass.
    const steps = Math.max(1, Math.ceil(goes * 40))
    for (let i = 0; i < steps; i++) this.#swim(goes / steps)
    this.#food(goes)
    this.#air(goes)
    return true
  }

  #swim(dt: number): void {
    const [width, height] = [this.#width, this.#height]
    const { x: atX, y: atY, on } = this.pointer
    for (const fish of this.#fish) {
      const kind = KINDS[fish.kind]
      const edge = 34 + this.#long(fish) * 0.7
      let speed = kind.speed * (0.75 + 0.5 * fish.seed)
      let ax = 0
      let ay = 0
      // It goes its own way, slowly up and down.
      const mood = this.#time * (0.16 + 0.14 * fish.seed) + fish.seed * 50
      ax +=
        Math.sin(mood) * speed * 0.35 +
        Math.sign(fish.vx || 1) * speed * (fish.x < edge || fish.x > width - edge ? 0 : 0.3)
      ay += Math.sin(mood * 1.7 + 2) * speed * 0.5

      const school = fish.kind === 'small'
      let [count, midX, midY, goX, goY] = [0, 0, 0, 0, 0]
      for (const other of this.#fish) {
        if (other === fish) continue
        const dx = other.x - fish.x
        const dy = other.y - fish.y
        const far = Math.hypot(dx, dy) || 1
        const together = school && other.kind === 'small'
        // Everybody keeps some room, so that no two look like one.
        const room = (this.#long(fish) + this.#long(other)) * (together ? 0.48 : 0.62)
        if (far < room) {
          const push = (1 - far / room) * (together ? 190 : 260)
          ax -= (dx / far) * push
          ay -= (dy / far) * push * 1.4
        }
        if (!together || far > 170) continue
        count++
        midX += dx
        midY += dy
        goX += other.vx
        goY += other.vy
      }
      if (count > 0) {
        ax += (midX / count) * 0.62 + (goX / count - fish.vx) * 1.5
        ay += (midY / count) * 0.62 + (goY / count - fish.vy) * 1.5
      }

      const crumb = this.#nearest(fish)
      if (crumb && fish.kind !== 'jelly') {
        const dx = crumb.x - fish.x
        const dy = crumb.y - fish.y
        const far = Math.hypot(dx, dy) || 1
        speed *= 2.3
        ax += (dx / far) * speed * 4.2
        ay += (dy / far) * speed * 4.2
        if (far < this.#long(fish) * 0.42 + 5) {
          this.#crumbs.splice(this.#crumbs.indexOf(crumb), 1)
          fish.glad = 1
          this.#puff(crumb.x, crumb.y, 3)
        }
      } else if (on > 0.05 && fish.kind !== 'jelly') {
        const dx = atX - fish.x
        const dy = atY - fish.y
        const far = Math.hypot(dx, dy) || 1
        if (far < SEES) {
          // They come and look, and keep a polite distance.
          const wish = (far - POLITE * (0.8 + 0.7 * fish.seed)) / far
          const pull = Math.max(-1.6, wish) * on * (1 - far / SEES) * 3.4
          ax += dx * pull
          ay += dy * pull
          speed *= 1 + 0.5 * on * smooth(far / SEES)
        }
      }
      const [top, foot] = [height * 0.11, height * (fish.kind === 'eel' ? 0.9 : 0.86)]
      if (fish.x < edge) ax += (edge - fish.x) * 9
      if (fish.x > width - edge) ax -= (fish.x - width + edge) * 9
      if (fish.y < top + edge * 0.5) ay += (top + edge * 0.5 - fish.y) * 6
      if (fish.y > foot - edge * 0.5) ay -= (fish.y - foot + edge * 0.5) * 6
      if (fish.kind === 'eel') ay += (height * 0.8 - fish.y) * 0.9

      if (fish.kind === 'jelly') {
        // It goes up with every stroke, and sinks between them.
        const stroke = Math.max(0, Math.sin(fish.beat * 2 * Math.PI)) ** 2
        const sinks = fish.y < height * 0.3 ? 14 : fish.y > height * 0.58 ? -7 : 5 * Math.sin(mood)
        ax = ax * 0.4 - fish.vx * 0.5
        ay = -stroke * 34 + 11 + sinks - fish.vy * 1.2
      }
      fish.vx += ax * dt
      fish.vy += ay * dt
      fish.vy *= Math.exp(-dt * 1.4)
      const now = Math.hypot(fish.vx, fish.vy) || 1
      // It has a pace, to which it comes back from both sides.
      const pace = 1 + (speed / now - 1) * (1 - Math.exp(-dt * 2.2))
      if (fish.kind !== 'jelly') {
        fish.vx *= pace
        fish.vy *= pace
      }
      fish.x = Math.min(width - 6, Math.max(6, fish.x + fish.vx * dt))
      fish.y = Math.min(height - 6, Math.max(6, fish.y + fish.vy * dt))
      const side = Math.abs(fish.vx) < 3 ? Math.sign(fish.face) || 1 : Math.sign(fish.vx)
      fish.face += (side - fish.face) * (1 - Math.exp(-dt * 5.5))
      fish.beat += dt * kind.beat * (fish.kind === 'jelly' ? 1 : 0.45 + (0.6 * now) / kind.speed)
      fish.glad *= Math.exp(-dt * 2.4)
    }
  }

  #nearest(fish: Fish): Crumb | null {
    let found: Crumb | null = null
    let least = SEES
    for (const crumb of this.#crumbs) {
      const far = Math.hypot(crumb.x - fish.x, crumb.y - fish.y)
      if (far < least) [found, least] = [crumb, far]
    }
    return found
  }

  #food(dt: number): void {
    const foot = this.#height * 0.93
    for (const crumb of this.#crumbs) {
      if (crumb.y < foot) {
        crumb.y = Math.min(foot, crumb.y + dt * (22 + 12 * crumb.seed))
        crumb.x += Math.sin(this.#time * 2.2 + crumb.seed * 20) * dt * 9
      } else crumb.age += dt
    }
    if (this.#crumbs.some(({ age }) => age > STALE))
      this.#crumbs = this.#crumbs.filter(({ age }) => age <= STALE)
  }

  #puff(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const seed = noise(this.#time * 5.7 + i * 3.3 + x)
      this.#bubbles.push({ x: x + (seed - 0.5) * 10, y, size: 1 + 1.6 * seed, age: 0, seed })
    }
    this.#bubbles = this.#bubbles.slice(-MOST_BUBBLES)
  }

  /** Air comes up from two springs in the ground, in strings. */
  #air(dt: number): void {
    this.#spring += dt
    const round = 0.24
    while (this.#spring > round) {
      this.#spring -= round
      const now = this.#time
      for (const [place, phase] of SPRINGS) {
        if ((now * 0.21 + phase) % 1 > 0.42) continue
        const seed = noise(now * 9.1 + phase * 40)
        this.#bubbles.push({
          x: this.#width * place + (seed - 0.5) * 8,
          y: this.#height * 0.93,
          size: 1.1 + 4.6 * seed ** 2.6,
          age: 0,
          seed,
        })
      }
    }
    for (const bubble of this.#bubbles) {
      bubble.age += dt
      bubble.y -= dt * (34 + 9 * bubble.size) * smooth(bubble.age * 3)
      bubble.x += Math.sin(bubble.age * 3.4 + bubble.seed * 20) * dt * 13
    }
    const top = this.#height * 0.075
    this.#bubbles = this.#bubbles.filter(({ y }) => y > top).slice(-MOST_BUBBLES)
  }

  draw(pen: Pen): void {
    if (this.#width === 0) return
    this.#light(pen)
    this.#plants(pen, false)
    const half = this.#fish.findIndex(({ near }) => near > 0.55)
    const front = half < 0 ? this.#fish.length : half
    this.#fish.forEach((fish, i) => {
      if (i === front) this.#plants(pen, true)
      this.#one(fish, pen)
    })
    if (front === this.#fish.length) this.#plants(pen, true)
    this.onPlaced?.()
    this.#floor(pen)
    for (const { x, y, age, seed } of this.#crumbs)
      pen.dot(x, y, 1.7 + seed, 0.95 * (1 - smooth((age - STALE + 1.5) / 1.5)), GOLD)
    for (const { x, y, size, age } of this.#bubbles) {
      const strong = smooth(age * 4) * 0.75
      if (size < 2.6) {
        pen.dot(x, y, size * 0.72, strong, WATER)
        continue
      }
      // A large one is a ring with a light in it.
      const dots = Math.round(size * 2.3)
      for (let i = 0; i < dots; i++) {
        const angle = (i / dots) * 2 * Math.PI
        pen.dot(x + Math.cos(angle) * size, y + Math.sin(angle) * size, 0.78, strong, WATER)
      }
      pen.dot(x - size * 0.34, y - size * 0.34, 0.85, strong, WATER)
    }
  }

  /** The surface, and the light that falls through it. */
  #light(pen: Pen): void {
    const [width, height] = [this.#width, this.#height]
    const time = this.#time
    const gap = 6
    for (let x = gap / 2; x < width; x += gap) {
      const wave = Math.sin(x * 0.021 + time * 0.9) + 0.5 * Math.sin(x * 0.049 - time * 1.3)
      const y = height * 0.062 + wave * 3
      const glint = smooth(Math.sin(x * 0.034 - time * 0.7) * 1.4 - 0.2)
      pen.dot(x, y, 0.9 + 0.75 * glint, 0.4 + 0.5 * glint, WATER)
      pen.dot(x + 3, y + 5, 0.65 + 0.3 * glint, 0.2 + 0.3 * glint, WATER)
    }
    for (let ray = 0; ray < 6; ray++) {
      const from = width * (0.04 + 0.19 * ray) + 26 * Math.sin(time * 0.13 + ray * 2)
      const wide = 26 + 26 * noise(ray * 3.7)
      const bright = 0.5 + 0.5 * Math.sin(time * 0.31 + ray * 1.9)
      const long = height * (0.42 + 0.3 * noise(ray * 1.9))
      for (let down = 12; down < long; down += 11) {
        const fade = (1 - down / long) ** 1.2
        const middle = from + down * 0.32
        const half = wide * (0.4 + (0.9 * down) / long)
        for (let across = -half; across <= half; across += 10)
          pen.dot(
            middle + across + (Math.round(down / 11) % 2) * 5,
            height * 0.08 + down,
            0.75,
            0.62 * fade * bright * (1 - Math.abs(across) / (half + 6)),
            WATER,
          )
      }
    }
  }

  #floor(pen: Pen): void {
    const [width, height] = [this.#width, this.#height]
    const gap = 6
    for (let row = 0; row < 7; row++) {
      const y = height * 0.935 + row * gap * 0.92
      if (y > height + 3) break
      for (let x = row % 2 ? gap / 2 : 0; x < width; x += gap) {
        const dune = 5 * Math.sin(x * 0.0126 + 1) + 2.4 * Math.sin(x * 0.031)
        const grain = noise(x * 1.7 + row * 31)
        // Light from above draws nets on the sand.
        const net = Math.sin(x * 0.045 + this.#time * 0.5) * Math.sin(x * 0.028 - this.#time * 0.34)
        pen.dot(
          x,
          y + dune,
          0.75 + 0.8 * grain * (row === 0 ? 1.2 : 0.8),
          0.24 + 0.26 * grain + 0.28 * smooth(net * 1.6),
          grain > 0.94 ? CORAL : INK,
        )
      }
    }
  }

  #plants(pen: Pen, front: boolean): void {
    const [width, height] = [this.#width, this.#height]
    const { x: atX, y: atY, on } = this.pointer
    const count = Math.max(5, Math.round(width / 82))
    for (let i = 0; i < count; i++) {
      if ((i % 3 === 0) !== front) continue
      const seed = noise(i * 4.7 + 0.3)
      // Most of them stand at the sides, and the middle is for the fish.
      const share = (i + 0.5 + (seed - 0.5) * 0.7) / count
      const x = width * share
      const side = Math.abs(share - 0.5) * 2
      const long = height * (0.14 + 0.2 * noise(i * 2.3) + 0.36 * side ** 2.2)
      const foot = height * 0.945
      const fern = i % 2 === 0
      const strong = front ? 0.85 : 0.5
      const gap = front ? 5 : 4.6
      let leaf = 0
      for (let up = 0; up < long; up += gap, leaf++) {
        const high = up / long
        const y = foot - up
        const sway =
          Math.sin(this.#time * 0.75 - up * 0.016 + i * 1.7) * (3 + 0.075 * long) * high ** 1.4
        let px = x + sway + Math.sin(up * 0.021 + i) * 5
        if (on > 0) {
          const dx = px - atX
          const far = Math.hypot(dx, y - atY)
          if (far < 80) px += (Math.sign(dx) || 1) * 20 * on * high * smooth(1 - far / 80)
        }
        const size = (front ? 1.5 : 1.2) * (1 - 0.45 * high)
        pen.dot(px, y, size, strong, PLANT)
        if (leaf % (fern ? 2 : 4) !== 1 || high > 0.97) continue
        const way = (leaf >> 1) % 2 ? 1 : -1
        const wide = fern
          ? (1 - high) * 5 + 1.5
          : 5.5 * Math.sin(Math.PI * Math.min(1, high + 0.12))
        for (let k = 1; k <= wide; k++) {
          const lean = fern ? 0.75 : 1.5
          const flutter = Math.sin(this.#time * 1.3 + up * 0.05 + k * 0.5) * k * 0.28
          for (const out of fern ? [1, -1] : [way])
            pen.dot(
              px + out * k * 3.7,
              y - k * lean * 2 + flutter,
              size * (0.95 - 0.1 * k),
              strong * (1 - 0.07 * k),
              PLANT,
            )
        }
      }
    }
  }

  #one(fish: Fish, pen: Pen): void {
    const { x, y, near, face, beat, glad, dots, tone } = fish
    const long = this.#long(fish) * (1 + 0.1 * glad)
    const strong = 0.42 + 0.56 * near
    if (fish.kind === 'jelly') {
      this.#jelly(fish, long, strong, pen)
      this.onPlace?.(fish.id, x, y, long * 0.5)
      return
    }
    const { bend, long: size, tail } = KINDS[fish.kind]
    const steep = Math.max(-0.62, Math.min(0.62, Math.atan2(fish.vy, Math.abs(fish.vx) + 12)))
    const [sin, cos] = [Math.sin(steep), Math.cos(steep)]
    const side = face < 0 ? -1 : 1
    // Never quite as thin as a line, or it would be gone for a moment while it turns round.
    const wide = side * Math.max(0.16, Math.abs(face))
    const phase = beat * 2 * Math.PI
    const waves = size > 2 ? 9 : 3.4
    const swish = 0.74 + 0.26 * Math.cos(phase)
    for (let i = 0; i < dots.length; i += 4) {
      let at = dots[i] ?? 0
      const across = dots[i + 1] ?? 0
      const part = dots[i + 3] ?? 0
      const wave = Math.sin(phase - at * waves) * bend * at ** (size > 2 ? 0.7 : 1.6)
      // The tail goes from side to side, and so it is seen wide and narrow.
      if (at > 1 && tail.long > 0.1) at = 1 + (at - 1) * swish
      const along = (0.52 - at) * long * wide
      const up = (across + wave) * long
      pen.dot(
        x + along * cos - up * sin * side,
        y + up * cos + Math.abs(along) * sin * (at < 0.52 ? 1 : -1),
        (dots[i + 2] ?? 0) * long,
        part === EYE ? 1 : strong * (part === MARK ? 0.96 : 0.9),
        part === EYE ? GROUND : part === MARK && tone !== INK ? INK : part === MARK ? WATER : tone,
      )
    }
    this.onPlace?.(fish.id, x, y, this.#half(fish))
  }

  /** A bell that opens and closes, and threads behind it. */
  #jelly({ x, y, beat, tone, vx }: Fish, long: number, strong: number, pen: Pen): void {
    const stroke = Math.max(0, Math.sin(beat * 2 * Math.PI)) ** 2
    const wide = long * (0.52 - 0.13 * stroke)
    const high = long * (0.44 + 0.1 * stroke)
    const rows = Math.max(6, Math.round(high / 3.6))
    const lean = Math.max(-0.4, Math.min(0.4, vx * 0.02))
    for (let row = 0; row <= rows; row++) {
      // Its rows are closer at the top, where it is round.
      const share = (row / rows) ** 1.45
      const half = wide * Math.sqrt(1 - (1 - share) ** 2) * (1 - 0.14 * stroke * share)
      const dots = Math.max(1, Math.round((half * 2) / 4.4))
      for (let i = 0; i <= dots; i++) {
        const out = dots === 1 ? 0 : (i / dots) * 2 - 1
        const rim = row === rows || Math.abs(out) > 0.99
        pen.dot(
          x + out * half + (1 - share) * lean * high,
          // The rim hangs in arches between the threads.
          y - high * (0.6 - share) + (row === rows ? 2.2 * Math.abs(Math.sin(out * 9.4)) : 0),
          rim ? 1.55 : 0.75 + 0.55 * (1 - share),
          strong * (rim ? 0.95 : 0.34 + 0.3 * (1 - share)),
          tone,
        )
      }
    }
    const threads = 7
    for (let thread = 0; thread < threads; thread++) {
      const out = (thread / (threads - 1)) * 2 - 1
      const reach = long * (0.85 + 0.45 * noise(thread * 3.3)) * (1 - 0.16 * stroke)
      for (let down = 0; down < reach; down += 4.2) {
        const share = down / reach
        const wave = Math.sin(this.#time * 1.7 - down * 0.085 + thread * 0.9) * 7 * share
        pen.dot(
          x + out * wide * 0.82 * (1 - 0.3 * share) + wave - lean * down * 0.7,
          y + high * 0.42 + down,
          1.15 * (1 - 0.55 * share),
          strong * (0.75 - 0.55 * share),
          tone,
        )
      }
    }
  }
}

/** Where air comes out of the ground, and when. */
const SPRINGS = [
  [0.17, 0.1],
  [0.72, 0.56],
] as const
