import { RING_SECONDS, ringLift } from '../dot-field/pattern'
import { Eye } from '../dot-globe/sphere'
import { Turn } from '../dot-globe/turn'
import { type Pen, Pointer, type Scene, type Spot } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { type Dot3DShape, type Solid, solidOf } from './solid'

export interface BodyLook {
  shape: Dot3DShape | readonly unknown[]
  speed: number
  color: Tone
}

const INK = 0
const LIGHT = 1

/** Radians a second by itself, seconds from one body to another, and how far the eye is away. */
const TURNS = 0.42
const CHANGE = 1.5
const EYE = 3.6
/** Pixels between two dots, and one cell of the map of what is in front. */
const GAP = 6
const CELL = 4
const MOST_RINGS = 3
/** From where the light comes when nobody points: the upper left. */
const SUN = { x: -0.52, y: 0.58 }

/** A list that is written where it is used is new every time, and still says the same shape. */
function sameShape(a: BodyLook['shape'], b: BodyLook['shape']): boolean {
  if (a === b) return true
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false
  return a.every((point: unknown, i) => {
    const other: unknown = b[i]
    if (Object.is(point, other)) return true
    if (!Array.isArray(point) || !Array.isArray(other)) return false
    return [0, 1, 2].every((k) => Object.is(point[k], other[k]))
  })
}

/** A body made of dots, which turns in the light. */
export class Body implements Scene {
  tones: readonly Tone[] = ['ink', 'accent']
  readonly turn = new Turn(0.35, 0.5, [-1.35, 1.35])
  readonly pointer = new Pointer()
  #look: BodyLook = { shape: 'torus', speed: 1, color: 'accent' }
  #solid: Solid | null = null
  /** The one it was before, while it changes. */
  #old: Solid | null = null
  #share = 1
  #width = 0
  #height = 0
  #radius = 0
  #onDark = true
  #rings: (Spot & { age: number })[] = []
  #sun = { ...SUN }
  readonly #eye = new Eye()
  /** Places and ways of the dots now, and the same as they are seen. */
  #at: Float32Array = new Float32Array(0)
  #out: Float32Array = new Float32Array(0)
  #seen = new Float32Array(0)
  #faces = new Float32Array(0)
  #front = new Float32Array(0)

  /** Pixels for one radian by hand. */
  get radius(): number {
    return this.#radius
  }

  show(look: BodyLook): void {
    const old = this.#look
    this.#look = look
    if (old.color !== look.color) this.tones = ['ink', look.color]
    if (this.#radius === 0 || sameShape(old.shape, look.shape)) return
    // In the middle of a change it goes on from the dots as they are.
    if (this.#share < 1 && this.#old) {
      const gap = this.#mix()
      this.#old = { ...this.#solid, at: this.#at.slice(), out: this.#out.slice(), gap }
    } else this.#old = this.#solid
    this.#share = 0
    this.#make()
  }

  fit(width: number, height: number, onDark: boolean): void {
    this.#onDark = onDark
    if (width === this.#width && height === this.#height) return
    this.#width = width
    this.#height = height
    this.#radius = Math.min(width, height) * 0.4
    this.#front = new Float32Array(Math.ceil(width / CELL + 1) * Math.ceil(height / CELL + 1))
    this.#old = null
    this.#share = 1
    this.#make()
  }

  #make(): void {
    const gap = Math.min(0.2, Math.max(0.03, GAP / Math.max(1, this.#radius)))
    this.#solid = solidOf(this.#look.shape, gap)
  }

  press(at: Spot): void {
    this.#rings = [...this.#rings.slice(1 - MOST_RINGS), { ...at, age: 0 }]
  }

  step(dt: number, motion: Motion): boolean {
    const still = motion === 'off'
    const lively = motion === 'lively' && this.#look.speed > 0
    let more = this.pointer.step(dt, still)
    if (this.turn.step(dt, motion)) more = true
    else if (lively && !this.turn.held) this.turn.by(-dt * TURNS * this.#look.speed, 0)
    if (this.#share < 1) {
      this.#share = motion === 'lively' ? Math.min(1, this.#share + dt / CHANGE) : 1
      more = true
    }
    for (const ring of this.#rings) ring.age += dt
    this.#rings = still ? [] : this.#rings.filter(({ age }) => age < RING_SECONDS)
    // The light goes to where somebody points, and back.
    const { x, y, on } = this.pointer
    const reach = Math.max(1, this.#radius * 1.25)
    const limit = (n: number) => Math.max(-1.1, Math.min(1.1, n))
    this.#sun = {
      x: SUN.x + (limit((x - this.#width / 2) / reach) - SUN.x) * on,
      y: SUN.y + (limit((this.#height / 2 - y) / reach) - SUN.y) * on,
    }
    return more || lively || this.#rings.length > 0
  }

  /** Mixes two bodies. Each dot leaves in its own moment, and swings out on its way. */
  #mix(): number {
    const { at, out, gap } = this.#solid ?? { at: this.#at, out: this.#out, gap: 0.1 }
    const old = this.#old
    if (this.#share >= 1 || !old || old.at.length === 0 || at.length === 0) {
      this.#old = null
      this.#at = at
      this.#out = out
      return gap
    }
    const [from, to] = [old.at.length / 3, at.length / 3]
    const count = Math.max(from, to)
    if (this.#at.length !== count * 3 || this.#at === at || this.#at === old.at) {
      this.#at = new Float32Array(count * 3)
      this.#out = new Float32Array(count * 3)
    }
    for (let i = 0; i < count; i++) {
      // The smaller body has some dots twice, in one place, and there two look like one.
      const a = Math.floor((i * from) / count) * 3
      const b = Math.floor((i * to) / count) * 3
      // From the top to the foot.
      const wait = 0.49 * (i / count) + 0.03 * noise(i)
      const share = smooth((this.#share - wait) / (1 - 0.52))
      const swing = 1 + 0.2 * Math.sin(Math.PI * share)
      for (let k = 0; k < 3; k++) {
        this.#at[i * 3 + k] =
          ((old.at[a + k] ?? 0) + ((at[b + k] ?? 0) - (old.at[a + k] ?? 0)) * share) * swing
        this.#out[i * 3 + k] =
          (old.out[a + k] ?? 0) + ((out[b + k] ?? 0) - (old.out[a + k] ?? 0)) * share
      }
    }
    return old.gap + (gap - old.gap) * this.#share
  }

  draw(pen: Pen): void {
    if (this.#radius === 0) return
    const gap = this.#mix()
    const count = this.#at.length / 3
    if (this.#seen.length !== count * 3) {
      this.#seen = new Float32Array(count * 3)
      this.#faces = new Float32Array(count * 3)
    }
    this.#eye.look(this.turn.yaw, this.turn.pitch)
    this.#eye.seeAll(this.#at, this.#seen)
    this.#eye.seeAll(this.#out, this.#faces)
    const [seen, faces, front] = [this.#seen, this.#faces, this.#front]
    const [middleX, middleY, radius] = [this.#width / 2, this.#height / 2, this.#radius]
    const across = Math.ceil(this.#width / CELL + 1)
    const cover = gap * 0.78
    const changes = this.#share < 1
    front.fill(-9)
    // First where each is seen, and what is in front.
    for (let i = 0; i < count * 3; i += 3) {
      const z = seen[i + 2] ?? 0
      const near = EYE / (EYE - z)
      const x = middleX + (seen[i] ?? 0) * radius * near
      const y = middleY - (seen[i + 1] ?? 0) * radius * near
      // Seen from the eye, and not from far away, or an edge of the cube would show too much.
      const [nx, ny, nz] = [faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0]
      const looks = nx * -(seen[i] ?? 0) + ny * -(seen[i + 1] ?? 0) + nz * (EYE - z)
      seen[i] = x
      seen[i + 1] = y
      if (looks <= 0 || changes) continue
      // Each dot covers a small round piece of the outside, which leans as the outside does there.
      const pixels = radius * near
      const steep = Math.max(0.12, nz)
      const left = Math.max(0, Math.ceil((x - cover * pixels) / CELL))
      const right = Math.min(across - 1, Math.floor((x + cover * pixels) / CELL))
      const top = Math.max(0, Math.ceil((y - cover * pixels) / CELL))
      const foot = Math.floor((y + cover * pixels) / CELL)
      for (let row = top; row <= foot; row++) {
        const dy = (y - row * CELL) / pixels
        for (let cell = left; cell <= right; cell++) {
          const dx = (cell * CELL - x) / pixels
          const dz = -(nx * dx + ny * dy) / steep
          if (dx * dx + dy * dy + dz * dz > cover * cover) continue
          const at = row * across + cell
          if (z + dz > (front[at] ?? 9)) front[at] = z + dz
        }
      }
    }
    const { x: sunX, y: sunY } = this.#sun
    const size = Math.hypot(sunX, sunY, 0.72)
    const [lx, ly, lz] = [sunX / size, sunY / size, 0.72 / size]
    // Half way between the light and the eye: what looks there shines.
    const half = Math.hypot(lx, ly, lz + 1)
    const large = gap * radius * 0.5
    for (let i = 0; i < count * 3; i += 3) {
      const x = seen[i] ?? 0
      const y = seen[i + 1] ?? 0
      const z = seen[i + 2] ?? 0
      const [nx, ny, nz] = [faces[i] ?? 0, faces[i + 1] ?? 0, faces[i + 2] ?? 0]
      const outside = nx * nx + ny * ny + nz * nz > 0.2
      const near = EYE / (EYE - z)
      let light = 0.5 + 0.42 * z
      let shine = 0
      if (outside) {
        const looks =
          nx * ((middleX - x) / radius / near) +
          ny * ((y - middleY) / radius / near) +
          nz * (EYE - z)
        if (looks <= 0) continue
        if (!changes) {
          const at = Math.round(y / CELL) * across + Math.round(x / CELL)
          // One cell further the outside can be nearer by as much as it leans.
          const lean = Math.min(5, Math.hypot(nx, ny) / Math.max(0.05, nz))
          if ((front[at] ?? -9) > z + gap * 0.9 + (lean * CELL * 0.75) / radius) continue
        }
        const lit = nx * lx + ny * ly + nz * lz
        light = 0.14 + 0.82 * Math.max(0, lit) + 0.12 * Math.max(0, -lit) * (1 - nz)
        shine = Math.max(0, (nx * lx + ny * ly + nz * (lz + 1)) / half) ** 26
        // Fades in at the edge, and does not jump.
        light *= smooth(looks * 1.6 + 0.35)
      }
      let lift = 0
      for (const ring of this.#rings)
        lift = Math.max(lift, ringLift(Math.hypot(x - ring.x, y - ring.y), ring.age))
      // On a light page the dots are the shade.
      const mark = this.#onDark || !outside ? light : 1 - 0.9 * Math.min(1, light + shine)
      const bright = Math.max(lift, this.#onDark ? shine : 0)
      pen.dot(
        x,
        y,
        large * near * (0.34 + 0.5 * mark + 0.28 * bright),
        Math.min(1, 0.22 + 0.78 * mark + bright),
        bright > 0.28 ? LIGHT : INK,
      )
    }
  }
}
