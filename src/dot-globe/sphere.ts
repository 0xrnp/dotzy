import { isPlace, type LatLon } from '../dot-map/geography'
import type { Point } from '../engine/geometry'

/** To the right, up, and towards the eye. The ground is 1 away from the middle. */
export type Vector = readonly [x: number, y: number, z: number]

const RAD = Math.PI / 180
const GOLDEN = Math.PI * (3 - Math.sqrt(5))

/** A place that is on the earth. `null` for numbers that are no place, so that nothing breaks. */
export function toVector(at: LatLon): Vector | null {
  if (!isPlace(at)) return null
  const [lat, lon] = at
  const up = Math.min(90, Math.max(-90, lat)) * RAD
  const across = Math.cos(up)
  return [across * Math.sin(lon * RAD), Math.sin(up), across * Math.cos(lon * RAD)]
}

/** The angles from which a place is seen in the middle. */
export const facing = ([x, y, z]: Vector) => ({
  yaw: Math.atan2(x, z),
  pitch: Math.asin(Math.min(1, Math.max(-1, y))),
})

/** As many dots as asked, evenly over a ball: three numbers each. No row and no seam is seen. */
export function ball(count: number): Float32Array {
  const out = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    const y = 1 - ((i + 0.5) * 2) / count
    const across = Math.sqrt(1 - y * y)
    const angle = i * GOLDEN
    out[i * 3] = across * Math.sin(angle)
    out[i * 3 + 1] = y
    out[i * 3 + 2] = across * Math.cos(angle)
  }
  return out
}

/** Turns places so that the one at `yaw` and `pitch` is in front. */
export class Eye {
  #sinYaw = 0
  #cosYaw = 1
  #sinPitch = 0
  #cosPitch = 1

  look(yaw: number, pitch: number): void {
    this.#sinYaw = Math.sin(yaw)
    this.#cosYaw = Math.cos(yaw)
    this.#sinPitch = Math.sin(pitch)
    this.#cosPitch = Math.cos(pitch)
  }

  see([x, y, z]: Vector): Vector {
    const away = x * this.#sinYaw + z * this.#cosYaw
    return [
      x * this.#cosYaw - z * this.#sinYaw,
      y * this.#cosPitch - away * this.#sinPitch,
      y * this.#sinPitch + away * this.#cosPitch,
    ]
  }

  /** The same for a whole list, into another one, because thousands of dots turn in each frame. */
  seeAll(from: Float32Array, into: Float32Array): void {
    const [sinYaw, cosYaw] = [this.#sinYaw, this.#cosYaw]
    const [sinPitch, cosPitch] = [this.#sinPitch, this.#cosPitch]
    for (let i = 0; i < from.length; i += 3) {
      const x = from[i] ?? 0
      const y = from[i + 1] ?? 0
      const z = from[i + 2] ?? 0
      const away = x * sinYaw + z * cosYaw
      into[i] = x * cosYaw - z * sinYaw
      into[i + 1] = y * cosPitch - away * sinPitch
      into[i + 2] = y * sinPitch + away * cosPitch
    }
  }
}

const SUN: Vector = [-0.47, 0.56, 0.68]
/** How much light falls on a place, from 0 to 1. The light comes from the upper left. */
export const lightOn = (x: number, y: number, z: number) =>
  Math.max(0, x * SUN[0] + y * SUN[1] + z * SUN[2])

/**
 * Points along the way between two places, over the ground, highest in the middle. The longest are
 * `most` above the ground there.
 */
export function arch(a: Vector, b: Vector, most = 0.25, count = 56): Vector[] {
  const dot = Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))
  const angle = Math.acos(dot)
  if (angle < 1e-4) return []
  // Two places right across from each other have every way between them. It goes over the north.
  const across = Math.sin(angle)
  const over: Vector = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [0, 0, 1]
  const lift = most * (0.2 + 0.8 * Math.min(1, angle / 2))
  return Array.from({ length: count + 1 }, (_, i): Vector => {
    const t = i / count
    const high = 1 + lift * 4 * t * (1 - t)
    if (across < 0.02) {
      const s = Math.sin(angle * t)
      const c = Math.cos(angle * t)
      return scale(
        unit([a[0] * c + over[0] * s, a[1] * c + over[1] * s, a[2] * c + over[2] * s]),
        high,
      )
    }
    const p = Math.sin((1 - t) * angle) / across
    const q = Math.sin(t * angle) / across
    return scale([a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q], high)
  })
}

const scale = ([x, y, z]: Vector, by: number): Vector => [x * by, y * by, z * by]
function unit([x, y, z]: Vector): Vector {
  const size = Math.hypot(x, y, z) || 1
  return [x / size, y / size, z / size]
}

/** Below zero a place is hidden behind the ball. Above, the more the further it is from hiding. */
export const clear = ([x, y, z]: Vector) => (z >= 0 ? z + 0.001 : Math.hypot(x, y) - 1)

/** The parts of a way that are not behind the ball, in pixels from the middle. */
export function visible(way: readonly Vector[], radius: number): Point[][] {
  const parts: Point[][] = []
  let part: Point[] | null = null
  const flat = ([x, y]: Vector): Point => [x * radius, -y * radius]
  for (let i = 0; i < way.length; i++) {
    const here = way[i]
    if (!here) continue
    const free = clear(here)
    const before = way[i - 1]
    if (before && free > 0 !== clear(before) > 0) {
      // Exactly to the edge, or the wire would grow and shrink in steps.
      const was = clear(before)
      const share = was / (was - free)
      const edge: Point = [
        (before[0] + (here[0] - before[0]) * share) * radius,
        -(before[1] + (here[1] - before[1]) * share) * radius,
      ]
      if (part) part.push(edge)
      else {
        part = [edge]
        parts.push(part)
      }
    }
    if (free <= 0) {
      part = null
      continue
    }
    if (!part) {
      part = []
      parts.push(part)
    }
    part.push(flat(here))
  }
  return parts.filter((points) => points.length > 1)
}
