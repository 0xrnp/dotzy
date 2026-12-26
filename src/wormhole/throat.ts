import type { Pen, Spot } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Tone } from '../engine/wire'
import { BLUE, GOLD, Space } from '../space/space'

const RINGS = 74
const AROUND = 72
const TRAVELLERS = 420
const WHOLE = Math.PI * 2
/** How far from the middle each side is drawn, and how far something travels. */
const EDGE = 1.35
const END = 1.6
const MOST_SENT = 8

export interface ThroatLook {
  speed: number
  colors: readonly [Tone, Tone] | undefined
  onArrive: (() => void) | undefined
}

/** Two skies, joined by a throat. `l` runs from one side, which is negative, to the other. */
export class Throat extends Space {
  #look: ThroatLook | null = null
  #sent: { l: number; angle: number }[] = []

  constructor(still = false) {
    super(still, 0.5, 0.42, 5)
  }

  show(look: ThroatLook): void {
    this.#look = look
    this.speed = look.speed
    this.paint(['ink', ...(look.colors ?? [GOLD, BLUE])])
  }

  press(at: Spot | null): void {
    if (this.#sent.length >= MOST_SENT) return
    const angle = at ? Math.atan2(at.y - this.height / 2, at.x - this.width / 2) : this.time
    this.#sent.push({ l: -EDGE, angle })
  }

  protected move(dt: number): void {
    // The narrower it is, the faster.
    for (const light of this.#sent) light.l += dt * (0.5 + 0.9 * Math.exp(-light.l * light.l * 3))
    this.#arrive((l) => l >= END)
  }

  protected settle(): void {
    this.#arrive(() => true)
  }

  #arrive(there: (l: number) => boolean): void {
    const arrived = this.#sent.filter(({ l }) => there(l))
    if (arrived.length === 0) return
    this.#sent = this.#sent.filter((light) => !arrived.includes(light))
    for (const _ of arrived) this.#look?.onArrive?.()
  }

  /** How wide it is there, and how high. */
  #wide(l: number): number {
    return Math.sqrt(l * l * 0.62 + 0.045) + 0.02 * Math.sin(this.time * 0.9 + l * 4)
  }
  #high(l: number): number {
    return -Math.asinh(l * 3.1) * 0.36
  }

  draw(pen: Pen): void {
    this.aim()
    this.sky(pen, 0)
    const time = this.time
    const grain = this.grain
    const rings = this.still ? 44 : RINGS
    for (let i = 0; i < rings; i++) {
      // Rings run through it, closer together where it is narrow.
      const place = ((i + ((time * 1.5) % 1)) / rings) * 2 - 1
      const l = Math.sign(place) * Math.abs(place) ** 1.5 * EDGE
      const wide = this.#wide(l)
      const high = this.#high(l)
      const turned = time * 0.12 + Math.atan(l * 2.4) * 1.3
      const edge = smooth((1 - Math.abs(place)) * 5)
      const narrow = Math.exp(-l * l * 9)
      const count = Math.round(AROUND * (0.45 + 0.55 * Math.min(1, wide)))
      for (let j = 0; j < count; j++) {
        const angle = (j / count) * WHOLE + turned
        let lit = 0
        for (const light of this.#sent) {
          const off = Math.abs(((angle - turned - light.angle + WHOLE * 99) % WHOLE) - Math.PI)
          const near = Math.exp(-((l - light.l) ** 2) * 60)
          lit = Math.max(lit, near * (0.45 + 0.55 * Math.exp(-off * off * 2)))
        }
        const seen = this.see(Math.cos(angle) * wide, high, Math.sin(angle) * wide)
        const face = 0.55 + 0.45 * smooth((seen.near - 0.82) * 2.6)
        const wave = 0.7 + 0.3 * Math.sin((j / count) * WHOLE * 6 - time * 1.1 + l * 8)
        const size = (0.75 + 0.8 * narrow + 1.5 * lit) * (0.75 + 0.35 * wave)
        const light = edge * face * (0.4 + 0.35 * wave + 0.4 * narrow) + lit
        // Both colours fade into the middle, dot by dot.
        const between = lit > 0.35 || narrow > 0.5 + 0.35 * noise(j * 3.1 + count)
        pen.dot(seen.x, seen.y, grain * seen.near * size, light, between ? 0 : l < 0 ? 1 : 2)
      }
    }
    // Stars of one side that go down and come out on the other.
    const travellers = this.still ? TRAVELLERS / 3 : TRAVELLERS
    for (let i = 0; i < travellers; i++) {
      const way = (noise(i * 3.1) + time * (0.03 + 0.03 * noise(i * 7.7))) % 1
      const l = (way * 2 - 1) * 1.5
      const over = 0.03 + noise(i * 5.7) * 0.05
      const wide = this.#wide(l) - over * 0.6
      const angle = noise(i * 9.1) * WHOLE + Math.atan(l * 2.4) * 2.6 + time * 0.1
      const high = this.#high(l) + over * -Math.tanh(l * 6)
      const seen = this.see(Math.cos(angle) * wide, high, Math.sin(angle) * wide)
      const light = smooth((1.5 - Math.abs(l)) * 3) * 0.95
      pen.dot(seen.x, seen.y, grain * seen.near * (0.8 + noise(i) * 1.1), light, l < 0 ? 1 : 2)
    }
  }
}
