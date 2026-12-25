import type { Spot } from '../dot-morph/scene'
import { makeTrack, type Point, spotAt, type Track } from '../engine/geometry'
import { noise, smooth } from '../engine/painters/shared'

/** Seconds from one strike to the next, at the least. Much less than three flashes in a second. */
const APART = 1.1
const EVERY = 5.5
/** How long one is seen. */
export const LASTS = 1.15
const PACE = 4.2

interface Strike {
  tracks: { track: Track; from: number }[]
  x: number
  age: number
}

/** A way that is kinked, from the cloud to the ground. */
function kinked(from: Spot, to: Spot, seed: number, kinks: number): Point[] {
  const across = to.x - from.x
  const down = to.y - from.y
  const wide = Math.hypot(across, down) * 0.085
  return Array.from({ length: kinks + 1 }, (_, i): Point => {
    const share = i / kinks
    // To the left and to the right in turns, or it would bend like a river.
    const side = i % 2 ? 1 : -1
    const off = i === 0 || i === kinks ? 0 : side * (0.15 + 0.85 * noise(seed + i * 2.3)) * wide
    return [from.x + across * share + off, from.y + down * share + off * 0.3]
  })
}

/** Lightning is a wire that is laid from a cloud to the ground, carries once, and breaks. */
export class Bolts {
  #strike: Strike | null = null
  #wait = 1.2
  #since = APART
  #count = 0

  get strike(): Strike | null {
    return this.#strike
  }

  /** How bright it is: two flashes, four tenths of a second apart, and then it goes out. */
  get glow(): number {
    const age = this.#strike?.age
    if (age === undefined) return 0
    const first = smooth(age / 0.05) * (1 - smooth((age - 0.1) / 0.2) * 0.72)
    const second = smooth((age - 0.4) / 0.05) * 0.85
    return Math.max(first, second) * (1 - smooth((age - 0.5) / (LASTS - 0.5)))
  }

  /** Strikes there now, unless one has just struck. */
  hit(from: Spot, to: Spot): void {
    if (this.#since < APART) return
    this.#since = 0
    this.#wait = EVERY * (0.6 + noise(this.#count * 3.3) * 0.8)
    const seed = ++this.#count * 13.7
    const path = kinked(from, to, seed, 13)
    const main = makeTrack(path)
    const tracks = [{ track: main, from: 0 }]
    for (const [at, side] of [
      [4, noise(seed) < 0.5 ? -1 : 1],
      [8, noise(seed) < 0.5 ? 1 : -1],
    ] as const) {
      const [x, y] = path[at] ?? [0, 0]
      const far = (to.y - from.y) * (0.2 + 0.1 * noise(seed + at))
      const end = { x: x + side * far * 0.72, y: y + far }
      tracks.push({ track: makeTrack(kinked({ x, y }, end, seed + at * 7, 5)), from: at / 13 })
    }
    this.#strike = { tracks, x: (from.x + to.x) / 2, age: 0 }
  }

  /** `place` says where the next one goes. Returns true while one is seen. */
  step(dt: number, much: number, place: (seed: number) => { from: Spot; to: Spot }): boolean {
    this.#since += dt
    if (this.#strike) {
      this.#strike.age += dt
      if (this.#strike.age > LASTS) this.#strike = null
    }
    if (much > 0.6) {
      this.#wait -= dt
      if (this.#wait <= 0 && !this.#strike) {
        const { from, to } = place(this.#count)
        this.hit(from, to)
      }
    }
    return this.#strike !== null
  }

  clear(): void {
    this.#strike = null
  }

  /** One that stands, for a picture that does not move. */
  stand(from: Spot, to: Spot): void {
    this.#since = APART
    this.#count = 0
    this.hit(from, to)
    if (this.#strike) this.#strike.age = 0.46
  }

  draw(dot: (x: number, y: number, radius: number, strength: number) => void): void {
    const strike = this.#strike
    if (!strike) return
    const { age } = strike
    const glow = this.glow
    const run = Math.min(1, age / 0.11)
    // It lets go in the middle, and its ends fall, as those of every broken wire.
    const broken = smooth((age - 0.62) / 0.5)
    const spot = { x: 0, y: 0, nx: 0, ny: 0 }
    for (const { track, from } of strike.tracks) {
      const lit = track.length * Math.min(1, Math.max(0, (run - from) / (1 - from)))
      const main = from === 0
      for (let far = 0, i = 0; far <= lit; far += PACE, i++) {
        spotAt(track, far, spot)
        const share = far / track.length
        const thick = (main ? 1.9 : 1.25) * (1 - share * 0.45)
        const hole = Math.abs(share - 0.5) < broken * 0.4
        if (hole && main) continue
        const drop = broken * 16 * (0.4 + noise(i))
        for (const side of main ? [-1, 1] : [0])
          dot(
            spot.x + spot.nx * side * 1.9,
            spot.y + spot.ny * side * 1.9 + drop,
            thick,
            Math.min(1, 0.25 + glow) * (1 - broken) * (0.8 + 0.2 * noise(i * 3.1 + side)),
          )
      }
    }
  }
}
