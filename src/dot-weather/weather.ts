import { ringLift } from '../dot-field/pattern'
import { type Pen, Pointer, type Scene, type Spot, within } from '../dot-morph/scene'
import { noise, smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { Bolts } from './bolt'
import { Lattice } from './clouds'
import { change, type DotWeatherKind, type Sky, skyOf } from './sky'

export interface WeatherLook {
  weather: DotWeatherKind
  night: boolean
  strength: number
  speed: number
  sun: Tone
  water: Tone
}

const INK = 0
const SUN = 1
const WATER = 2

/** How quickly one weather becomes another, and seconds until snow lies or is gone. */
const CHANGE = 1.5
const FALLS = 26
const MELTS = 5
const MOST_DROPS = 620
const MOST_FLAKES = 420
const MOST_WAVES = 3
/** Pixels around the pointer that fog, rain and snow go around. */
const REACH = 92
/** Pixels between two dots of the snow on the ground, and its rows at the most. */
const GROUND = 5
const DEEPEST = 7
/** Seconds that a drop is seen after it came down. */
const SPLASH = 0.5

const share = (n: number) => n - Math.floor(n)

/** How deep the snow lies along the ground, for a depth of 1. */
const dune = (x: number) =>
  Math.max(0.3, 0.72 + 0.28 * Math.sin(x * 0.0106) + 0.16 * Math.sin(x * 0.031 + 2))

/** Weather made of dots. */
export class Weather implements Scene {
  tones: readonly Tone[] = ['ink', 'ink', 'ink']
  readonly pointer = new Pointer()
  /** How loud a dot may be at a place, because of the words in front. */
  loud: ((x: number, y: number) => number) | null = null
  readonly #lattice = new Lattice()
  readonly #bolts = new Bolts()
  #look: WeatherLook | null = null
  #sky: Sky | null = null
  #goal: Sky = skyOf('sun', false, 1)
  #width = 0
  #height = 0
  #onDark = true
  #time = 40
  /** What has fallen goes on by itself, because it falls faster in a storm. */
  #fall = 40
  /** How much snow lies, from 0 to 1. */
  #lies = 0
  #waves: (Spot & { age: number })[] = []
  #pen: Pen | null = null

  show(look: WeatherLook): void {
    const old = this.#look
    this.#look = look
    if (old?.sun !== look.sun || old.water !== look.water)
      this.tones = ['ink', look.sun, look.water]
    const { weather, night, strength } = look
    this.#goal = skyOf(weather, night, within(strength, 0, 2, 1))
    if (this.#sky) return
    this.#sky = { ...this.#goal }
    // As if it had been like this for a while.
    this.#lies = this.#goal.snow * 0.7
    this.#still()
  }

  fit(width: number, height: number, onDark: boolean): void {
    this.#width = width
    this.#height = height
    this.#onDark = onDark
    this.#lattice.fit(width, height)
    this.#bolts.clear()
    this.#still()
  }

  press(at: Spot): void {
    if ((this.#sky?.bolt ?? 0) > 0.5) {
      this.#bolts.hit(this.#cloudOver(at.x), at.y > this.#height * 0.45 ? at : this.#ground(at.x))
      return
    }
    this.#waves = [...this.#waves.slice(1 - MOST_WAVES), { ...at, age: 0 }]
  }

  step(dt: number, motion: Motion): boolean {
    const sky = this.#sky
    if (!sky) return false
    const off = motion === 'off'
    const lively = motion === 'lively'
    const changes = change(sky, this.#goal, off ? 1 : 1 - Math.exp(-dt * CHANGE))
    const speed = lively ? within(this.#look?.speed, 0, 5, 1) : 0
    const goes = dt * speed
    this.#time += goes
    this.#fall += goes * (0.85 + 0.3 * sky.wind)
    this.#lattice.drift(goes, sky.wind)
    // Snow comes and goes also in calm motion, as a part of the change.
    const passes = speed > 0 ? goes : changes ? dt * 6 : 0
    const deep = this.#goal.snow
    if (off || (speed === 0 && !changes)) this.#lies = deep * 0.7
    else if (deep > 0) this.#lies = Math.min(deep, this.#lies + passes / FALLS)
    else this.#lies = Math.max(0, this.#lies - passes / MELTS)

    // In real seconds: at any speed, no more than three flashes in one.
    if (speed > 0) {
      this.#bolts.step(dt, sky.bolt, (seed) => {
        const x = this.#width * (0.14 + 0.72 * noise(seed * 4.1 + 0.2))
        return { from: this.#cloudOver(x), to: this.#ground(x + this.#width * 0.05) }
      })
    } else this.#still()
    for (const wave of this.#waves) wave.age += dt
    this.#waves = off ? [] : this.#waves.filter(({ age }) => age < 1.5)
    const follows = this.pointer.step(dt, off)
    return changes || follows || speed > 0 || this.#waves.length > 0
  }

  /** The lightning of a picture that does not move. It is there, and does not flash. */
  #still(): void {
    if (this.#width === 0) return
    if (this.#goal.bolt < 0.5) this.#bolts.clear()
    else if (!this.#bolts.strike) {
      const x = this.#width * 0.7
      this.#bolts.stand(this.#cloudOver(x), this.#ground(x - this.#width * 0.06))
    }
  }

  #cloudOver = (x: number): Spot => ({ x, y: this.#height * 0.3 })
  #ground = (x: number): Spot => ({ x, y: this.#height * 0.965 })

  draw(pen: Pen): void {
    const sky = this.#sky
    if (!sky || this.#width === 0) return
    this.#pen = pen
    this.#lattice.fill(sky, this.#time)
    if (sky.night > 0.01) this.#stars(sky)
    if (sky.sun > 0.01) {
      if (sky.night < 0.99) this.#sun(sky)
      if (sky.night > 0.01) this.#moon(sky)
    }
    this.#clouds(sky)
    this.#bolts.draw((x, y, radius, strength) => this.#dot(x, y, radius, strength, SUN))
    if (sky.wind > 0.5) this.#gusts(smooth((sky.wind - 0.5) * 2))
    if (sky.rain > 0.01) this.#rain(sky)
    if (sky.snow > 0.01) this.#snow(sky)
    if (this.#lies > 0.005) this.#cover()
  }

  /** All that is drawn goes around the pointer, swells in a wave, and steps back behind words. */
  #dot(x: number, y: number, radius: number, strength: number, tone: number, parts = 0): void {
    let [px, py] = [x, y]
    const { x: atX, y: atY, on } = this.pointer
    if (parts > 0 && on > 0) {
      const dx = x - atX
      const dy = y - atY
      const far = Math.sqrt(dx * dx + dy * dy) || 1
      if (far < REACH) {
        // Nothing is lost: what was in the middle is now at the edge.
        const free = REACH * 0.62 * parts * on
        const out = free + (far * (REACH - free)) / REACH
        px = atX + (dx / far) * out
        py = atY + (dy / far) * out
      }
    }
    let lift = 0
    for (const wave of this.#waves)
      lift = Math.max(lift, ringLift(Math.hypot(px - wave.x, py - wave.y), wave.age))
    const loud = 0.24 + 0.76 * (this.loud?.(px, py) ?? 1)
    this.#pen?.dot(
      px,
      py,
      radius * (0.66 + 0.34 * loud) * (1 + lift * 0.7),
      Math.min(1, strength + lift * 0.3) * loud,
      tone,
    )
  }

  /** How much of what is behind the clouds is seen at this place. */
  #open(x: number, y: number): number {
    return 1 - Math.min(1, this.#lattice.at(x, y) * 1.25)
  }

  #clouds({ night, dark }: Sky): void {
    const { columns, gap, cover, light } = this.#lattice
    const strike = this.#bolts.strike
    const glow = this.#bolts.glow
    const { x: atX, y: atY, on } = this.pointer
    const reach = Math.min(330, this.#width * 0.24 + 70)
    for (let at = 0; at < cover.length; at++) {
      let there = cover[at] ?? 0
      if (there < 0.03) continue
      const column = at % columns
      const x = (column + 0.5) * gap
      const y = ((at - column) / columns + 0.5) * gap
      let lit = (light[at] ?? 0) * (1 - night * 0.3) * (1 - dark * 0.34)
      let flash = 0
      if (strike && glow > 0) {
        // It comes from the foot of the cloud, and gets lost in it.
        const far = Math.hypot(x - strike.x, (y - this.#height * 0.3) * 1.3)
        flash = smooth(1 - far / reach) * glow
      }
      lit = Math.min(1, lit + flash * 0.75)
      if (on > 0) {
        // A hand parts them.
        const far = Math.hypot(x - atX, y - atY)
        if (far < REACH * 1.2) there *= 1 - on * 0.92 * smooth(1.25 - far / (REACH * 0.96))
      }
      // Ink on a light page is shade, so there the feet of the clouds are what is drawn.
      const mark = this.#onDark ? lit : 0.2 + 0.62 * (1 - lit) * there + dark * 0.16
      this.#dot(
        x,
        y,
        gap * 0.5 * (0.2 + 0.76 * mark) * Math.sqrt(there),
        (0.24 + 0.7 * mark) * there,
        flash > 0.3 + 0.5 * noise(at * 1.7) ? SUN : INK,
      )
    }
  }

  get #light(): Spot & { size: number } {
    const [width, height] = [this.#width, this.#height]
    return {
      x: width * (width < 520 ? 0.72 : 0.79),
      y: height * 0.27,
      size: Math.min(width * 0.12, height * 0.135, 84),
    }
  }

  /** The middle of a sun or a moon: an even field of dots, as the seeds of a sunflower. */
  #seeds(size: number, gap: number, seed: (x: number, y: number, far: number) => void): void {
    const count = Math.round((Math.PI * size * size) / gap ** 2)
    for (let i = 0; i < count; i++) {
      const far = Math.sqrt((i + 0.5) / count)
      const angle = i * 2.399963 + this.#time * 0.03
      seed(Math.sin(angle) * far * size, Math.cos(angle) * far * size, far)
    }
  }

  #sun(sky: Sky): void {
    const { x, y: high, size } = this.#light
    // It goes down when the night comes.
    const y = high + smooth(sky.night) * this.#height * 0.5
    const strong = (1 - smooth(sky.night * 1.3)) * (0.35 + 0.65 * sky.sun)
    const gap = Math.min(7, Math.max(4, size * 0.12))
    const time = this.#time
    this.#seeds(size, gap, (dx, dy, far) => {
      const breath = 0.5 + 0.5 * Math.sin(time * 1.1 - far * 5)
      const open = this.#open(x + dx, y + dy)
      this.#dot(
        x + dx,
        y + dy,
        gap * (0.46 - 0.16 * far ** 2 + 0.03 * breath) * (0.4 + 0.6 * open),
        (0.86 + 0.14 * breath) * strong * open,
        SUN,
      )
    })
    const rays = 16
    for (let ray = 0; ray < rays; ray++) {
      const angle = (ray / rays) * 2 * Math.PI + time * 0.045
      const dots = ray % 2 ? 5 : 9
      for (let i = 0; i < dots; i++) {
        // Light runs out along them.
        const wave = 0.5 + 0.5 * Math.sin(time * 1.9 - i * 0.75 + (ray % 2) * 1.6)
        const out = size + gap * (1.7 + i * 1.02)
        const px = x + Math.cos(angle) * out
        const py = y + Math.sin(angle) * out
        const fade = 1 - i / (dots + 1)
        this.#dot(
          px,
          py,
          gap * (0.14 + 0.2 * fade + 0.07 * wave),
          fade * (0.5 + 0.5 * wave) * strong * sky.sun * this.#open(px, py),
          SUN,
        )
      }
    }
  }

  #moon(sky: Sky): void {
    const { x, y: high, size } = this.#light
    const y = high + (1 - smooth(sky.night)) * this.#height * 0.5
    const strong = smooth(sky.night * 1.4 - 0.4) * (0.4 + 0.6 * sky.sun)
    const gap = Math.min(6.4, Math.max(3.8, size * 0.11))
    this.#seeds(size * 0.92, gap, (dx, dy) => {
      // The part that the earth keeps dark is still there, faintly.
      const shade = Math.hypot(dx + size * 0.42, dy + size * 0.2) / size
      const lit = smooth((shade - 0.8) * 7)
      const sea = 1 - 0.34 * smooth(Math.sin(dx * 0.13 + 1) * Math.sin(dy * 0.11) * 2.2)
      const open = this.#open(x + dx, y + dy)
      this.#dot(
        x + dx,
        y + dy,
        gap * (0.1 + 0.35 * lit * sea) * (0.4 + 0.6 * open),
        (0.22 + 0.74 * lit) * strong * open,
        INK,
      )
    })
  }

  #stars({ night }: Sky): void {
    const count = Math.min(170, (this.#width * this.#height) / 3600)
    for (let i = 0; i < count; i++) {
      const x = share(i * 0.7548776662 + 0.3) * this.#width
      const y = share(i * 0.569840291 + 0.1) ** 1.25 * this.#height * 0.9
      const seed = noise(i * 3.3)
      const wave = 0.5 + 0.5 * Math.sin(this.#time * (0.5 + seed) + i * 2.4)
      const near = seed ** 5
      this.#dot(
        x,
        y,
        0.55 + 1.1 * near + 0.25 * wave * near,
        (0.26 + 0.5 * near + 0.2 * wave) * smooth(night * 1.5 - 0.5) * this.#open(x, y),
        INK,
      )
    }
  }

  /** How far rain and snow lean, in pixels for each pixel that they fall. */
  #rain({ rain, wind }: Sky): void {
    const [width, height] = [this.#width, this.#height]
    const usual = Math.min(MOST_DROPS, (width * height) / 950)
    const lean = wind * 0.62
    const step = Math.hypot(1, lean)
    for (let i = 0; i < usual; i++) {
      const there = smooth((rain * usual - i) / 12)
      if (there <= 0) break
      const near = noise(i * 5.7) ** 1.4
      const foot = height - 3 - near * height * 0.055
      const speed = 520 + 380 * near
      const lasts = (foot + 40) / speed
      const all = this.#fall / (lasts + SPLASH + 0.12) + noise(i * 2.9)
      const round = Math.floor(all)
      const age = (all - round) * (lasts + SPLASH + 0.12)
      const lands = share(noise(i * 1.7) + round * 0.618034) * (width + 60) - 30
      const strong = there * (0.55 + 0.45 * near)
      if (age < lasts) {
        const y = age * speed - 40
        const x = lands - (foot - y) * lean
        // It comes out of the cloud, and is not seen in front of it.
        const out = this.#open(x, y) * smooth((y - height * 0.12) / (height * 0.2))
        const size = 0.95 + 0.75 * near
        for (let k = 0; k < 6; k++) {
          const back = k * (3.1 + 1.2 * near)
          this.#dot(
            x - (back * lean) / step,
            y - back / step,
            size * (1 - k * 0.11),
            strong * out * (1 - k * 0.15),
            WATER,
            0.8,
          )
        }
        continue
      }
      this.#splash(lands, foot, (age - lasts) / SPLASH, near, strong, i + round)
    }
  }

  #splash(x: number, y: number, age: number, near: number, strong: number, seed: number): void {
    if (age >= 1) return
    const fade = (1 - age) ** 1.3
    const size = 0.8 + 0.65 * near
    const wide = (5 + 11 * near) * (1 - (1 - age) ** 2)
    for (let k = 0; k < 8; k++) {
      const angle = (k / 8) * 2 * Math.PI + seed
      this.#dot(
        x + Math.cos(angle) * wide,
        y + Math.sin(angle) * wide * 0.28,
        size * 0.8,
        strong * fade * 0.75,
        WATER,
      )
    }
    for (let k = 0; k < 3; k++) {
      const way = (k - 1) * 0.8 + (noise(seed * 3.1 + k) - 0.5) * 0.9
      const up = (13 + 15 * near) * (0.7 + 0.5 * noise(seed + k * 1.9))
      this.#dot(
        x + way * 17 * age,
        y - 4 * up * age * (1 - age),
        size * (1.15 - age * 0.4),
        strong * fade * 1.2,
        WATER,
      )
    }
  }

  #snow({ snow, wind }: Sky): void {
    const [width, height] = [this.#width, this.#height]
    const usual = Math.min(MOST_FLAKES, (width * height) / 1500)
    for (let i = 0; i < usual; i++) {
      const there = smooth((snow * usual - i) / 12)
      if (there <= 0) break
      const near = noise(i * 4.3) ** 2
      const speed = 17 + 40 * near
      const all = (this.#fall * speed) / (height + 40) + noise(i * 2.3)
      const round = Math.floor(all)
      const y = (all - round) * (height + 40) - 20
      const sway = Math.sin(this.#fall * (0.5 + 0.5 * noise(i)) + i * 1.7) * (5 + 12 * near)
      const from = share(noise(i * 1.7) + round * 0.618034) * (width + 80)
      const x = share((from + y * wind * 2.6) / (width + 80)) * (width + 80) - 40 + sway
      const out = this.#open(x, y) * smooth((y - height * 0.06) / (height * 0.2))
      const strong = there * out * (0.34 + 0.56 * near)
      const size = 1 + 1.05 * near
      // It ends where the snow lies.
      if (y > height - this.#deep(x)) continue
      this.#dot(x, y, size, strong, INK, 0.9)
      if (near < 0.5) continue
      // One that is near is a crystal.
      const turn = this.#fall * (noise(i * 7) - 0.5) + i
      for (let k = 0; k < 6; k++) {
        const angle = turn + (k * Math.PI) / 3
        const arm = 2.2 + 2.8 * near
        const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
        this.#dot(x + cos * arm, y + sin * arm, size * 0.55, strong, INK, 0.9)
        this.#dot(x + cos * arm * 1.8, y + sin * arm * 1.8, size * 0.4, strong * 0.75, INK, 0.9)
      }
    }
  }

  /** How high the snow lies here, in pixels. */
  #deep(x: number): number {
    return dune(x) * this.#lies * DEEPEST * GROUND
  }

  #cover(): void {
    const count = Math.ceil(this.#width / GROUND)
    const left = (this.#width - (count - 1) * GROUND) / 2
    for (let i = 0; i < count; i++) {
      const x = left + i * GROUND
      const rows = this.#deep(x) / GROUND
      for (let row = 0; row < rows; row++) {
        const top = Math.min(1, rows - row)
        // Snow that is pressed together is denser, and its upper edge is what the light meets.
        const edge = smooth(1.6 - (rows - row) * 0.45)
        this.#dot(
          x + (row % 2 ? GROUND / 2 : 0),
          this.#height - 2.5 - row * GROUND * 0.86,
          (0.75 + 1.05 * edge) * top,
          (0.3 + 0.55 * edge) * (0.82 + 0.18 * noise(i * 5 + row * 31)),
          INK,
        )
      }
    }
  }

  /** Wind is seen by lines that run, and curl up at their ends. */
  #gusts(strong: number): void {
    const [width, height] = [this.#width, this.#height]
    const count = Math.max(6, Math.min(14, Math.round(height / 40)))
    for (let i = 0; i < count; i++) {
      const lasts = 3.6 + 2 * noise(i * 3.9)
      const all = this.#time / lasts + noise(i * 1.3)
      const round = Math.floor(all)
      const age = all - round
      const seed = i * 7.7 + round * 3.1
      const curl = Math.min(34, height * 0.075) * (0.7 + 0.6 * noise(seed))
      const run = width * (0.42 + 0.4 * noise(seed + 1))
      const start = width * (noise(seed + 2) * 0.62 - 0.16)
      const y = height * (0.16 + (0.74 * (i + 0.5)) / count) + (noise(seed + 3) - 0.5) * 30
      const curls = noise(seed + 4) < 0.66
      const length = run + (curls ? curl * 5.4 : 0)
      const head = length * 1.42 * (1 - (1 - age) ** 1.7)
      const tail = length * 0.42
      for (let far = Math.max(0, head - tail); far < Math.min(length, head); far += 4.4) {
        let [px, py] = [start + far, y + 9 * Math.sin((far / width) * 7 + i)]
        if (far > run) {
          // A loop that becomes narrower.
          const angle = (far - run) / curl
          const size = curl * (1 - angle * 0.115)
          py = y + 9 * Math.sin((run / width) * 7 + i) - curl + Math.cos(angle) * size
          px = start + run + Math.sin(angle) * size
        }
        const place = (far - (head - tail)) / tail
        this.#dot(
          px,
          py,
          0.75 + 1.05 * place,
          strong * smooth(place * 1.6) * (0.35 + 0.5 * place),
          INK,
        )
      }
    }
  }
}
