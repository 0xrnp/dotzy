import { pair } from '../dot-morph/pair'
import type { Cloud, DrawDot } from '../dot-morph/swarm'
import { noise, smooth } from '../engine/painters/shared'

/**
 * - `ball`: even in all directions
 * - `ring`: a tilted hoop around a small heart
 * - `willow`: slow sparks that fall like branches
 * - `crackle`: every spark goes off once more at its end
 */
export type BurstKind = 'ball' | 'ring' | 'willow' | 'crackle'
export const KINDS: readonly BurstKind[] = ['ball', 'ring', 'willow', 'crackle']

/** The most dots at once. A phone still draws that many sixty times a second. */
const MOST = 3400
/**
 * Seconds between two bursts, at the least. More than three flashes in a second can make people
 * ill, so there are never more than three bursts, however often somebody presses.
 */
const APART = 0.36
/** A press that would have to wait longer than this is forgotten. */
const PATIENCE = 1.2
/** Seconds that a rocket climbs through a whole sky. */
const CLIMB = 1.15
/** Seconds the letters stand in the sky. */
const HOLD = 3.4
/** Seconds until the last letter has begun to fall. */
const FALL = 0.7
const FALLING = 1.7
/** How quickly a spark is drawn to its place in a letter, and how much of its swing is taken. */
const PULL = 6.4
const SWING = 0.8

const X = 0
const Y = 1
const VX = 2
const VY = 3
const RADIUS = 4
const RED = 5
const AGE = 8
const LIFE = 9
/** What air takes of its speed, and what the ground adds to it. */
const DRAG = 10
const WEIGHT = 11
const SEED = 12
const KIND = 13
const HOME_X = 14
const HOME_Y = 15
const HOME_RADIUS = 16
const HOME_RED = 17
/** The age at which a spark of a letter is called to its place. */
const CALL = 20
/** The time at which it lets go. */
const LETS_GO = 21
const EACH = 22

/** Seconds after which a letter that stays is in its place. */
const STANDS = 1.6

const SPARK = 0
/** What a rocket or a branch of a willow leaves behind. It hangs in the air and goes out. */
const EMBER = 1
const BRANCH = 2
const CRACKS = 3
const LETTER = 4
const CRUMB = 5

interface Rocket {
  x: number
  y: number
  fromX: number
  fromY: number
  toX: number
  toY: number
  /** When it left, and when it goes off. */
  start: number
  end: number
  /** The same moment on the clock of all skies. */
  booked: number
  color: number
  /** Seconds since it left its last ember. */
  since: number
  goesOff: () => void
}

/** When bursts went off and will go off, for all skies that one person sees at the same time. */
export class Flashes {
  #booked: number[] = []
  #last = Number.NEGATIVE_INFINITY

  /** The first free time from `soon` on, or null when that is more than `patience` later. */
  book(now: number, soon: number, patience: number): number | null {
    this.#booked = this.#booked.filter((at) => at > now - APART).sort((a, b) => a - b)
    let time = soon
    for (const at of this.#booked) if (Math.abs(at - time) < APART) time = at + APART
    if (time - soon > patience) return null
    this.#booked.push(time)
    return time
  }

  cancel(time: number): void {
    const at = this.#booked.indexOf(time)
    if (at >= 0) this.#booked.splice(at, 1)
  }

  /**
   * True when a burst may go off right now. A sky that stood still for a while comes back later
   * than it had booked, so the list alone is not enough.
   */
  go(now: number): boolean {
    if (Math.abs(now - this.#last) < APART) return false
    this.#last = now
    return true
  }
}

interface Look {
  width: number
  height: number
  /** Pixels between two dots of the letters. */
  gap: number
  /** Red, green and blue in one number each. */
  colors: readonly number[]
}

export interface Program {
  words: Cloud | null
  /** Bursts beside those of the words. */
  bursts: number
}

/** Rockets, sparks and letters, without any drawing. */
export class Sky {
  #look: Look = { width: 1, height: 1, gap: 5, colors: [0] }
  #dots = new Float32Array(0)
  #count = 0
  #time = 0
  #rockets: Rocket[] = []
  #plan: { at: number; act: () => void }[] = []
  #born = 1
  #moving = false
  readonly #flashes: Flashes
  readonly #clock: () => number

  /** Skies on one page share `flashes`, and then also a clock in seconds. */
  constructor(flashes = new Flashes(), clock?: () => number) {
    this.#flashes = flashes
    this.#clock = clock ?? (() => this.#time)
  }

  get length(): number {
    return this.#count
  }

  set look(look: Look) {
    this.#look = look
  }

  clear(): void {
    for (const { booked } of this.#rockets) this.#flashes.cancel(booked)
    this.#count = 0
    this.#rockets = []
    this.#plan = []
  }

  /** Plans one show, from now on. */
  start({ words, bursts }: Program): void {
    const { width, height } = this.#look
    const now = this.#time
    const wide = Math.min(1, width / 700)
    const extra = (at: number, i: number, low = false) => {
      const kind = KINDS[i % KINDS.length] ?? 'ball'
      // Left and right in turns, and never twice at the same height.
      const x = (i % 2 === 0 ? 0.08 : 0.58) + this.#random() * 0.34
      const y = low ? 0.2 + this.#random() * 0.3 : 0.12 + this.#random() * 0.16
      this.#later(at, () =>
        // On a busy page some of these stay away, so that the words come in time.
        this.launch(kind, x * width, y * height, {
          small: words !== null && !low,
          patience: PATIENCE,
        }),
      )
    }
    if (!words || words.x.length === 0) {
      for (let i = 0; i < bursts; i++) extra(now + i * 0.75 + this.#random() * 0.25, i, true)
      return
    }
    const parts = chunks(words, Math.max(1, Math.min(5, Math.round(width / 170))))
    // The first ones wake people up, and then every rocket brings a part of the words.
    const before = Math.min(2, bursts)
    for (let i = 0; i < before; i++) extra(now + i * 0.45, i)
    const begins = now + before * 0.45 + 0.25
    // They all find their times now, so that it is known when the last one is there.
    const stand = { until: 0 }
    const last = parts.reduce(
      (end, part, i) => Math.max(end, this.#carry(words, part, begins + i * 0.42, stand)),
      begins,
    )
    const written = last + 1.3
    const letsGo = written + HOLD
    stand.until = letsGo
    const after = Math.max(0, bursts - before)
    const during = Math.floor(after / 2)
    for (let i = 0; i < during; i++) extra(written - 0.4 + (i * (HOLD - 1.2)) / during, i + before)
    for (let i = during; i < after; i++)
      extra(letsGo - 0.5 + (i - during) * 0.5 * (2 - wide), i + before, true)
  }

  /** Sends a rocket to a place. False when there are too many on the way already. */
  launch(
    kind: BurstKind,
    atX: number,
    atY: number,
    { small = false, patience = Number.POSITIVE_INFINITY, exact = false } = {},
  ): boolean {
    const { colors, width, height } = this.#look
    const color = colors[Math.floor(this.#random() * colors.length)] ?? 0
    const size = Math.min(150, Math.max(46, Math.min(width, height) * 0.24)) * (small ? 0.8 : 1)
    // All of it can be seen, unless somebody pointed at the edge.
    const within = (n: number, end: number) =>
      exact ? n : Math.max(size * 0.85, Math.min(end - size * 0.85, n))
    const [x, y] = [within(atX, width), within(atY, height)]
    const goesOff = () => this.burst(kind, x, y, size, color)
    return this.#climb(x, y, color, this.#time, patience, goesOff) !== null
  }

  /** A rocket for a press. It comes soon or not at all. */
  press(x: number, y: number): boolean {
    const kind = KINDS[Math.floor(this.#random() * KINDS.length)] ?? 'ball'
    return this.launch(kind, x, y, { patience: PATIENCE, exact: true })
  }

  /** Goes off at once. `size` is how far most sparks get. */
  burst(kind: BurstKind, x: number, y: number, size: number, color: number): void {
    const { gap, colors } = this.#look
    const unit = Math.min(1.25, size / 90)
    const radius = Math.max(1.1, gap * 0.34)
    const other = colors[(colors.indexOf(color) + 1) % colors.length] ?? color
    if (kind === 'ring') {
      const count = Math.round(64 * unit)
      const lean = this.#random() * Math.PI
      const flat = 0.28 + this.#random() * 0.4
      for (let i = 0; i < count; i++) {
        const angle = (i / count) * 2 * Math.PI
        const [across, down] = [Math.cos(angle), Math.sin(angle) * flat]
        const vx = across * Math.cos(lean) - down * Math.sin(lean)
        const vy = across * Math.sin(lean) + down * Math.cos(lean)
        const fast = size * 1.15 * 2.3
        this.#add(SPARK, x, y, vx * fast, vy * fast, radius * 1.1, color, 1.5, 2.3, 55)
      }
      this.#ball(SPARK, x, y, size * 0.34, Math.round(26 * unit), radius * 0.8, other, 1.2, 2.6, 55)
      return
    }
    if (kind === 'willow') {
      // Less air and more time: they rise a little, and then hang down.
      this.#ball(
        BRANCH,
        x,
        y - size * 0.1,
        size * 0.86,
        Math.round(46 * unit),
        radius,
        color,
        2.7,
        1.7,
        88,
      )
      return
    }
    const cracks = kind === 'crackle'
    const count = Math.round((cracks ? 90 : 150) * unit * unit + 20)
    this.#ball(
      cracks ? CRACKS : SPARK,
      x,
      y,
      size,
      count,
      radius,
      color,
      cracks ? 1.15 : 1.6,
      2.4,
      60,
    )
    if (!cracks)
      this.#ball(SPARK, x, y, size * 0.5, Math.round(count * 0.3), radius, other, 1.3, 2.4, 60)
  }

  /** Letters that stay. They are there at once, or `grow` out of nothing. */
  write(words: Cloud, grow = false): void {
    this.#room(words.x.length)
    for (let i = 0; i < words.x.length; i++) {
      const at = this.#letter(words, i, words.x[i] ?? 0, words.y[i] ?? 0, 0, 0, Infinity)
      const d = this.#dots
      d.copyWithin(at + RED, at + HOME_RED, at + HOME_RED + 3)
      if (grow) continue
      d[at + RADIUS] = words.radius[i] ?? 0
      d[at + AGE] = STANDS
    }
  }

  /** A picture of bursts for a sky in which nothing moves. */
  still(words: Cloud | null): void {
    const { width, height, colors } = this.#look
    const size = Math.min(130, Math.max(30, Math.min(width, height) * 0.17))
    const spots = [
      [0.13, 0.2],
      [0.85, 0.17],
      [0.2, 0.86],
      [0.8, 0.84],
    ] as const
    this.clear()
    spots.forEach(([x, y], i) => {
      const kind = KINDS[i] ?? 'ball'
      const within = (n: number, end: number) => Math.max(size * 1.1, Math.min(end - size * 1.1, n))
      const color = colors[i % colors.length] ?? 0
      this.burst(kind, within(x * width, width), within(y * height, height), size, color)
    })
    for (let i = 0; i < 44; i++) this.step(1 / 60)
    this.#plan = []
    if (!words) return
    // Every letter keeps a clear edge, and the bursts are seen behind and between the words.
    const { gap } = this.#look
    const cell = gap * 1.6
    const nameOf = (x: number, y: number) => Math.round(x / cell) * 10_000 + Math.round(y / cell)
    const taken = new Set<number>()
    words.x.forEach((x, i) => {
      const y = words.y[i] ?? 0
      for (const dx of [-cell, 0, cell])
        for (const dy of [-cell, 0, cell]) taken.add(nameOf(x + dx, y + dy))
    })
    for (let i = this.#count - 1; i >= 0; i--)
      if (taken.has(nameOf(this.#dots[i * EACH + X] ?? 0, this.#dots[i * EACH + Y] ?? 0)))
        this.#remove(i)
    this.write(words)
  }

  /** Advances by `dt` seconds. Returns true until there is nothing but letters that stay. */
  step(dt: number): boolean {
    this.#time += dt
    const due = this.#plan.filter(({ at }) => at <= this.#time)
    if (due.length > 0) this.#plan = this.#plan.filter(({ at }) => at > this.#time)
    for (const { act } of due) act()
    this.#rise()
    const steps = Math.max(1, Math.ceil(dt * 61))
    for (let i = 0; i < steps; i++) this.#move(dt / steps)
    return this.#moving
  }

  draw(dot: DrawDot): void {
    const d = this.#dots
    const time = this.#time
    for (const { x, y, color, start } of this.#rockets)
      if (time >= start)
        dot(x, y, this.#look.gap * 0.42, 1, color & 255, (color >> 8) & 255, (color >> 16) & 255)
    for (let at = 0; at < this.#count * EACH; at += EACH) {
      const kind = d[at + KIND] ?? 0
      const age = d[at + AGE] ?? 0
      const life = d[at + LIFE] ?? 1
      const seed = d[at + SEED] ?? 0
      const x = d[at + X] ?? 0
      const y = d[at + Y] ?? 0
      const red = d[at + RED] ?? 0
      const green = d[at + RED + 1] ?? 0
      const blue = d[at + RED + 2] ?? 0
      let radius = d[at + RADIUS] ?? 0
      let strength = 1
      if (kind === LETTER) {
        // Each one at its own pace, so the words glitter and never blink.
        const glitter = 0.5 + 0.5 * Math.sin(time * (2.2 + seed * 3.4) + seed * 40)
        // Those that stay come to rest, and are only as uneven as any other dots.
        const stays = d[at + LETS_GO] === Number.POSITIVE_INFINITY
        const stands = smooth((age - 1) / 0.8) * (stays ? 0.5 : 1)
        strength = 1 - stands * 0.34 * glitter
        radius *= 1 - stands * 0.16 * glitter
        const left = (d[at + LETS_GO] ?? 0) + FALLING * (0.7 + 0.3 * seed) - time
        if (left < FALLING * 0.6) {
          const out = smooth(left / (FALLING * 0.6))
          strength *= out
          radius *= 0.45 + 0.55 * out
        }
      } else if (kind === EMBER) {
        const out = 1 - age / life
        strength = 0.62 * out
        radius *= 0.5 + 0.5 * out
      } else if (kind === CRUMB) strength = ((seed * 97 + age * 21) | 0) % 2 === 0 ? 1 : 0.35
      else {
        const out = 1 - smooth((age / life - 0.45) / 0.55)
        strength = out
        radius *= 0.55 + 0.45 * out
      }
      const vx = d[at + VX] ?? 0
      const vy = d[at + VY] ?? 0
      const speed = kind === EMBER ? 0 : smooth(Math.hypot(vx, vy) / 340)
      for (let tail = 3; tail > 0 && speed > 0.08; tail--) {
        const behind = tail * 0.017
        const dim = strength * speed * (0.62 - tail * 0.15)
        dot(x - vx * behind, y - vy * behind, radius * (1 - tail * 0.17), dim, red, green, blue)
      }
      dot(x, y, radius, strength, red, green, blue)
    }
  }

  #random(): number {
    return noise(this.#born++ * 1.37)
  }

  #later(at: number, act: () => void): void {
    this.#plan.push({ at, act })
  }

  /**
   * Sends a rocket up at `leaves`, or later, so that it goes off far enough from all others. Gives
   * the time at which it does, or null when that is too late.
   */
  #climb(
    x: number,
    y: number,
    color: number,
    leaves: number,
    patience: number,
    goesOff: () => void,
  ): number | null {
    const { width, height } = this.#look
    const climbs = CLIMB * (0.55 + 0.45 * smooth((height - y) / height))
    const now = this.#clock()
    const ahead = now - this.#time
    const booked = this.#flashes.book(now, leaves + climbs + ahead, patience)
    if (booked === null) return null
    const end = booked - ahead
    const lean = (this.#random() - 0.5) * width * 0.14
    this.#rockets.push({
      x: x + lean,
      y: height,
      fromX: x + lean,
      fromY: height + 6,
      toX: x,
      toY: y,
      // One that has to wait waits on the ground, so that it does not hang in the air.
      start: end - climbs,
      end,
      booked,
      color,
      since: 0,
      goesOff,
    })
    return end
  }

  #rise(): void {
    const { gap } = this.#look
    const time = this.#time
    const now = this.#clock()
    const there = this.#rockets.filter(({ end }) => end <= time && this.#flashes.go(now))
    if (there.length > 0) this.#rockets = this.#rockets.filter((one) => !there.includes(one))
    for (const { goesOff } of there) goesOff()
    for (const rocket of this.#rockets) {
      const { start, end, fromX, fromY, toX, toY } = rocket
      if (time < start) continue
      const left = Math.max(0, 1 - (time - start) / (end - start))
      // Fast at first and slower and slower, as something thrown up into the air.
      const x = toX + (fromX - toX) * left * left
      const y = toY + (fromY - toY) * left * left
      rocket.since += Math.hypot(x - rocket.x, y - rocket.y)
      rocket.x = x
      rocket.y = y
      while (rocket.since > gap * 1.5) {
        rocket.since -= gap * 1.5
        const wind = (this.#random() - 0.5) * gap * 0.7
        this.#add(
          EMBER,
          x + wind,
          y + rocket.since,
          wind * 3,
          12,
          gap * 0.3,
          rocket.color,
          0.75,
          2,
          14,
        )
      }
    }
  }

  /** One rocket brings the sparks for a part of the words. Gives the time at which it goes off. */
  #carry(words: Cloud, part: Uint32Array, leaves: number, stand: { until: number }): number {
    const { colors, gap, width } = this.#look
    const x = part.reduce((sum, i) => sum + (words.x[i] ?? 0), 0) / part.length
    const y = part.reduce((sum, i) => sum + (words.y[i] ?? 0), 0) / part.length
    const color = colors[Math.floor(this.#random() * colors.length)] ?? 0
    const end = this.#climb(x, y, color, leaves, Number.POSITIVE_INFINITY, () => {
      const size = Math.max(60, Math.min(170, width * 0.16))
      const fast = Float32Array.from(part, () => 0)
      const down = fast.slice()
      part.forEach((_, i) => {
        const [vx, vy] = this.#direction(i, part.length)
        fast[i] = vx * size * 2.3
        down[i] = vy * size * 2.3
      })
      // A spark that flies to the left takes a place on the left.
      const homes = {
        x: Float32Array.from(part, (i) => (words.x[i] ?? 0) - x),
        y: Float32Array.from(part, (i) => (words.y[i] ?? 0) - y),
      }
      const { from, to } = pair({ x: fast, y: down }, homes)
      this.#room(part.length)
      from.forEach((spark, i) => {
        const home = part[to[i] ?? 0] ?? 0
        const at = this.#letter(words, home, x, y, fast[spark] ?? 0, down[spark] ?? 0, stand.until)
        this.#dots[at + RADIUS] = gap * 0.32
        this.#paint(at + RED, color)
      })
    })
    return end ?? leaves
  }

  /** A direction in space as it is seen from the ground: dense at the edge, some to the front. */
  #direction(i: number, count: number): [number, number] {
    const up = 1 - (2 * (i + 0.5)) / count
    const around = i * 2.399963 + this.#random() * 0.5
    const flat = Math.sqrt(1 - up * up)
    const near = 0.8 + 0.2 * this.#random()
    return [Math.cos(around) * flat * near, Math.sin(around) * flat * near]
  }

  #ball(
    kind: number,
    x: number,
    y: number,
    size: number,
    count: number,
    radius: number,
    color: number,
    life: number,
    drag: number,
    weight: number,
  ): void {
    for (let i = 0; i < count; i++) {
      const [vx, vy] = this.#direction(i, count)
      const lasts = life * (0.72 + 0.28 * this.#random())
      const fast = size * drag
      this.#add(kind, x, y, vx * fast, vy * fast, radius, color, lasts, drag, weight)
    }
  }

  #room(more: number): void {
    const need = (this.#count + more) * EACH
    if (this.#dots.length >= need) return
    const dots = new Float32Array(Math.max(need, this.#dots.length * 2))
    dots.set(this.#dots.subarray(0, this.#count * EACH))
    this.#dots = dots
  }

  #paint(at: number, color: number): void {
    this.#dots[at] = color & 255
    this.#dots[at + 1] = (color >> 8) & 255
    this.#dots[at + 2] = (color >> 16) & 255
  }

  #add(
    kind: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    radius: number,
    color: number,
    life: number,
    drag: number,
    weight: number,
  ): number {
    // Letters always find room. What only decorates does not.
    if (kind !== LETTER && this.#count >= (kind === EMBER ? MOST * 0.85 : MOST)) return -1
    this.#room(1)
    const at = this.#count++ * EACH
    this.#dots.fill(0, at, at + EACH)
    this.#dots.set([x, y, vx, vy, radius], at)
    this.#paint(at + RED, color)
    this.#dots.set([0, life, drag, weight, this.#random(), kind], at + AGE)
    return at
  }

  #letter(
    words: Cloud,
    i: number,
    x: number,
    y: number,
    vx: number,
    vy: number,
    letsGo: number,
  ): number {
    const at = this.#add(LETTER, x, y, vx, vy, 0, 0, Number.POSITIVE_INFINITY, 2.3, 60)
    const d = this.#dots
    d[at + HOME_X] = words.x[i] ?? 0
    d[at + HOME_Y] = words.y[i] ?? 0
    d[at + HOME_RADIUS] = words.radius[i] ?? 0
    this.#paint(at + HOME_RED, words.color[i] ?? 0)
    const seed = d[at + SEED] ?? 0
    d[at + CALL] = 0.42 + seed * 0.4
    // From left to right, like rain that moves on.
    d[at + LETS_GO] = letsGo + (((words.x[i] ?? 0) / this.#look.width) * 0.6 + seed * 0.4) * FALL
    return at
  }

  /** The last one takes its place. */
  #remove(i: number): void {
    const last = --this.#count * EACH
    this.#dots.copyWithin(i * EACH, last, last + EACH)
  }

  #move(dt: number): void {
    const time = this.#time
    const ground = this.#look.height * 1.3
    this.#moving = this.#rockets.length > 0 || this.#plan.length > 0
    for (let i = this.#count - 1; i >= 0; i--) {
      const d = this.#dots
      const at = i * EACH
      const kind = d[at + KIND] ?? 0
      const age = (d[at + AGE] ?? 0) + dt
      d[at + AGE] = age
      let vx = d[at + VX] ?? 0
      let vy = d[at + VY] ?? 0
      const x = d[at + X] ?? 0
      const y = d[at + Y] ?? 0
      const letsGo = d[at + LETS_GO] ?? 0
      if (kind === LETTER && age > (d[at + CALL] ?? 0) && time < letsGo) {
        const called = smooth((age - (d[at + CALL] ?? 0)) / 0.45)
        const pull = PULL * PULL * called
        vx += (((d[at + HOME_X] ?? 0) - x) * pull - vx * 2 * SWING * PULL) * dt
        vy += (((d[at + HOME_Y] ?? 0) - y) * pull - vy * 2 * SWING * PULL) * dt
        const fresh = 1 - Math.exp(-dt * 5 * called)
        for (let part = 0; part < 3; part++) {
          const now = d[at + RED + part] ?? 0
          d[at + RED + part] = now + ((d[at + HOME_RED + part] ?? 0) - now) * fresh
        }
        const radius = d[at + RADIUS] ?? 0
        d[at + RADIUS] = radius + ((d[at + HOME_RADIUS] ?? 0) - radius) * fresh
      } else {
        const falls = kind === LETTER && time >= letsGo
        const slows = Math.exp(-(d[at + DRAG] ?? 0) * (falls ? 0.5 : 1) * dt)
        vx = vx * slows + (falls ? ((d[at + SEED] ?? 0) - 0.5) * 46 * dt : 0)
        vy = vy * slows + (d[at + WEIGHT] ?? 0) * (falls ? 3.4 : 1) * dt
      }
      d[at + VX] = vx
      d[at + VY] = vy
      d[at + X] = x + vx * dt
      d[at + Y] = y + vy * dt

      if (kind === BRANCH) {
        // A dot every few pixels makes the branch.
        const seed = d[at + SEED] ?? 0
        const every = 0.055
        const before = Math.floor((age - dt + seed * every) / every)
        if (Math.floor((age + seed * every) / every) !== before) this.#leave(at)
      }
      const over =
        kind === LETTER ? time > letsGo + FALLING : age >= (d[at + LIFE] ?? 0) || y > ground
      if (!over) {
        if (letsGo !== Number.POSITIVE_INFINITY || age < STANDS) this.#moving = true
        continue
      }
      if (kind === CRACKS) this.#crack(at)
      this.#remove(i)
    }
  }

  /** What a branch leaves behind. */
  #leave(at: number): void {
    const d = this.#dots
    const [x = 0, y = 0] = d.subarray(at, at + 2)
    const [red = 0, green = 0, blue = 0] = d.subarray(at + RED, at + RED + 3)
    const radius = (d[at + RADIUS] ?? 0) * 0.85
    const color = red | (green << 8) | (blue << 16)
    const late = 1 - (d[at + AGE] ?? 0) / (d[at + LIFE] ?? 1)
    this.#add(EMBER, x, y, 0, 0, radius, color, 0.35 + 0.6 * late, 1, 9)
  }

  #crack(at: number): void {
    const d = this.#dots
    const [x = 0, y = 0] = d.subarray(at, at + 2)
    const [red = 0, green = 0, blue = 0] = d.subarray(at + RED, at + RED + 3)
    const radius = (d[at + RADIUS] ?? 0) * 0.62
    const color = red | (green << 8) | (blue << 16)
    const turn = this.#random() * Math.PI
    for (let k = 0; k < 4; k++) {
      const angle = turn + (k * Math.PI) / 2
      const fast = 60 + 70 * this.#random()
      const life = 0.22 + 0.3 * this.#random()
      const [vx, vy] = [Math.cos(angle) * fast, Math.sin(angle) * fast]
      this.#add(CRUMB, x, y, vx, vy, radius, color, life, 5, 40)
    }
  }
}

/** Parts words from left to right into pieces with about as many dots. */
function chunks({ x }: Cloud, count: number): Uint32Array[] {
  const order = Uint32Array.from(x, (_, i) => i).sort((a, b) => (x[a] ?? 0) - (x[b] ?? 0))
  const size = Math.ceil(order.length / count)
  return Array.from({ length: count }, (_, i) => order.slice(i * size, (i + 1) * size)).filter(
    ({ length }) => length > 0,
  )
}
