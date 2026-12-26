import type { Pen, Spot } from '../dot-morph/scene'

/** Lengths are radii of the shadow, from its middle, so a box may change its size meanwhile. */
interface Falling extends Spot {
  vx: number
  vy: number
}
interface Bit extends Falling {
  heat: number
}
export interface Thrown extends Falling {
  age: number
  bits: Bit[]
  torn: boolean
  trail: Spot[]
}

const PULL = 7
/** Closer than this it comes apart. */
const TEARS = 2.15
const BITS = 150
const RADIUS = 0.085
const TRAIL = 44
/** Seconds after which whatever still goes around is taken in. */
const OLDEST = 16

export function throwAt({ x, y }: Spot): Thrown {
  const far = Math.max(2.9, Math.hypot(x, y))
  const angle = Math.atan2(y, x)
  // Too slow to stay in orbit. It goes around the way the ring does.
  const speed = Math.sqrt(PULL / far) * 0.84
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
  const bits = Array.from({ length: BITS }, (_, i): Bit => {
    // Placed like the seeds of a sunflower, so the ball is even.
    const out = Math.sqrt((i + 0.5) / BITS)
    const [dx, dy] = [Math.cos(i * 2.39996), Math.sin(i * 2.39996)]
    return { x: dx * out * RADIUS, y: dy * out * RADIUS, vx: 0, vy: 0, heat: 1 - out }
  })
  return {
    x: cos * far,
    y: sin * far,
    vx: sin * speed,
    vy: -cos * speed,
    age: 0,
    bits,
    torn: false,
    trail: [],
  }
}

/** Returns true once it is inside. */
function fall(it: Falling, dt: number): boolean {
  const steps = 4
  for (let i = 0; i < steps; i++) {
    const far = Math.hypot(it.x, it.y)
    if (far < 0.96) return true
    const pull = (PULL / far ** 3) * (dt / steps)
    const drag = 1 - 0.12 * (1 + 2 / far) * (dt / steps)
    it.vx = (it.vx - it.x * pull) * drag
    it.vy = (it.vy - it.y * pull) * drag
    it.x += (it.vx * dt) / steps
    it.y += (it.vy * dt) / steps
  }
  return false
}

/** Moves it on, and returns how many of its dots went in, as a share of all. */
export function moveStar(star: Thrown, dt: number): number {
  star.age += dt
  if (!star.torn) {
    star.trail.unshift({ x: star.x, y: star.y })
    if (star.trail.length > TRAIL) star.trail.pop()
    fall(star, dt)
    const far = Math.hypot(star.x, star.y)
    if (far >= TEARS) return 0
    star.torn = true
    for (const bit of star.bits) {
      // The side that faces the hole gets less speed and the other one more, which draws a star
      // out into a stream.
      const side = (bit.x * star.x + bit.y * star.y) / far / RADIUS
      const gain = 1.16 + side * 0.62
      bit.x += star.x
      bit.y += star.y
      bit.vx = star.vx * gain
      bit.vy = star.vy * gain
    }
    return 0
  }
  const before = star.bits.length
  star.bits = star.age > OLDEST ? [] : star.bits.filter((bit) => !fall(bit, dt))
  return (before - star.bits.length) / BITS
}

/** The last two are the places of its own colour and of the hottest one. */
export function drawStar(
  pen: Pen,
  star: Thrown,
  { x, y, radius }: Spot & { radius: number },
  [own, hot]: readonly [number, number],
): void {
  const grow = Math.min(1, star.age * 4)
  const grain = Math.max(0.75, Math.min(1.35, radius / 70))
  star.trail.forEach((past, i) => {
    if (star.torn || i % 2) return
    const left = 1 - i / TRAIL
    pen.dot(x + past.x * radius, y + past.y * radius, (0.4 + left) * grain, left * 0.6, own)
  })
  if (star.torn) {
    for (const bit of star.bits) {
      // What falls in heats up.
      const close = Math.max(0, 1.9 - Math.hypot(bit.x, bit.y))
      const tone = bit.heat * 0.6 + close > 0.62 ? hot : own
      const [atX, atY] = [x + bit.x * radius, y + bit.y * radius]
      const long = radius * 0.012
      pen.dot(atX, atY, 0.95 * grain, 0.95, tone)
      pen.dot(atX - bit.vx * long, atY - bit.vy * long, 0.7 * grain, 0.5, tone)
    }
    return
  }
  const far = Math.hypot(star.x, star.y)
  // It leans towards the hole before it breaks.
  const lean = Math.min(0.7, (TEARS / far) ** 3 * 0.7)
  const [inX, inY] = [-star.x / far, -star.y / far]
  for (const bit of star.bits) {
    const along = (bit.x * inX + bit.y * inY) * (1 + lean) * grow
    const beside = (bit.y * inX - bit.x * inY) * (1 - lean * 0.35) * grow
    pen.dot(
      x + (star.x + along * inX - beside * inY) * radius,
      y + (star.y + along * inY + beside * inX) * radius,
      0.85 * grain,
      0.55 + bit.heat * 0.45,
      bit.heat > 0.55 ? hot : own,
    )
  }
  // Four points, as a bright star has in a photograph.
  const reach = RADIUS * radius * (2.3 + 0.4 * Math.sin(star.age * 7)) * grow
  for (let i = 1; i <= 5; i++) {
    const out = (i / 5) * reach
    const size = 0.85 * grain * (1.1 - i / 6)
    const [atX, atY] = [x + star.x * radius, y + star.y * radius]
    pen.dot(atX + out, atY, size, 0.8, own)
    pen.dot(atX - out, atY, size, 0.8, own)
    pen.dot(atX, atY + out, size, 0.8, own)
    pen.dot(atX, atY - out, size, 0.8, own)
  }
}
