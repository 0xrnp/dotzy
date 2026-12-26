import { noise } from '../engine/painters/shared'

/** What a universe is like inside. */
export type UniverseKind = 'spiral' | 'planets' | 'lattice' | 'pulse' | 'clouds' | 'knot'
export const KINDS: readonly UniverseKind[] = [
  'spiral',
  'planets',
  'lattice',
  'pulse',
  'clouds',
  'knot',
]

/** Puts a dot into a bubble whose middle is 0, 0 and whose edge is 1 away. */
type Put = (x: number, y: number, size: number, light: number, bright?: boolean) => void

/** One frame of a universe, in about `count` dots. */
type Law = (put: Put, count: number, time: number, seed: number) => void

const WHOLE = Math.PI * 2

/** A flat disc that is seen from the side a little. */
const leaning = (seed: number) => {
  const flat = 0.42 + 0.2 * Math.sin(seed)
  const [sin, cos] = [Math.sin(seed), Math.cos(seed)]
  return (x: number, y: number) => [x * cos - y * flat * sin, x * sin + y * flat * cos] as const
}

const spiral: Law = (put, count, time, seed) => {
  const lean = leaning(seed)
  for (let i = 0; i < count; i++) {
    const [n, soft] = [noise(i * 1.7 + seed), noise(i * 7.9)]
    const far = n ** 0.7
    const angle =
      (i % 2) * Math.PI +
      far * 5 +
      (soft + noise(i * 5.3) + noise(i * 3.7) - 1.5) * 1.1 +
      time * 0.25
    const [x, y] = lean(Math.cos(angle) * far, Math.sin(angle) * far)
    put(x, y, 0.5 + soft * 0.8, 0.35 + 0.65 * (1 - far), far < 0.2)
  }
}

const planets: Law = (put, count, time, seed) => {
  const lean = leaning(seed)
  for (let i = 0; i < count; i++) {
    const [n, out] = [noise(i * 1.7 + seed) * WHOLE, Math.sqrt(noise(i * 7.9))]
    const ring = i % 5
    const far = 0.27 + ring * 0.16
    if (i < count * 0.2) put(Math.cos(n) * out * 0.13, Math.sin(n) * out * 0.13, 1, 0.95, true)
    else if (i < count * 0.42) {
      const angle = ring * 2 + (time * 0.5) / far
      const [x, y] = lean(Math.cos(angle) * far, Math.sin(angle) * far)
      const size = out * (0.032 + 0.011 * ((ring * 3) % 5))
      put(x + Math.cos(n) * size, y + Math.sin(n) * size, 0.9, 1)
    } else {
      const [x, y] = lean(Math.cos(n) * far, Math.sin(n) * far)
      put(x, y, 0.45, 0.34)
    }
  }
}

const lattice: Law = (put, count, time) => {
  const side = 7
  const all = side ** 3
  const [sin, cos] = [Math.sin(time * 0.3), Math.cos(time * 0.3)]
  // All of them, or every second one in a small bubble.
  const step = count < 200 ? 2 : 1
  for (let i = 0; i < all; i += step) {
    const at = (n: number) => ((n % side) / (side - 1)) * 2 - 1
    const [a, up, b] = [at(i), at(Math.floor(i / side)), at(Math.floor(i / side / side))]
    if (Math.hypot(a, up, b) > 1.2) continue
    const near = 2.6 / (2.6 - (a * sin + b * cos))
    const light = 0.2 + 0.4 * near + 0.25 * Math.sin(time * 2 + i)
    put((a * cos - b * sin) * near * 0.5, up * near * 0.5, 0.5 * near + 0.5, light, near > 1.4)
  }
}

const pulse: Law = (put, count, time, seed) => {
  const beat = 0.5 + 0.42 * Math.sin(time * 0.8 + seed)
  for (let i = 0; i < count; i++) {
    const far = Math.sqrt(noise(i * 1.7 + seed)) * beat + 0.06
    const angle = noise(i * 3.3 + seed) * WHOLE + Math.sin(time * 0.4) * 2 * (1.2 - far)
    const light = 0.4 + 0.5 * (1 - beat)
    put(Math.cos(angle) * far, Math.sin(angle) * far, 0.6 + (1 - beat) * 0.9, light, i % 5 === 0)
  }
}

const clouds: Law = (put, count, time, seed) => {
  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996
    const far = 0.93 * Math.sqrt((i + 0.5) / count)
    const [x, y] = [Math.cos(angle) * far, Math.sin(angle) * far]
    const thick =
      Math.sin(x * 5 + seed + time * 0.5 + Math.sin(y * 4 - time * 0.3) * 1.6) *
      Math.cos(y * 5 - time * 0.35)
    if (thick > -0.15) put(x, y, 0.5 + thick * 1.1, 0.25 + thick * 0.75, thick > 0.86)
  }
}

const knot: Law = (put, count, time) => {
  for (let i = 0; i < count; i++) {
    const place = (i / count) * WHOLE * 3
    const angle = place + time * 0.2
    const over = Math.sin((place * 5) / 3)
    const far = 0.55 + 0.3 * Math.cos((place * 5) / 3) + 0.05 * (noise(i * 7.9) - 0.5)
    const run = 0.5 + 0.5 * Math.sin(place * 3 - time * 3)
    const light = 0.3 + 0.25 * (over + 1) * 0.5 + 0.45 * run
    put(Math.cos(angle) * far, Math.sin(angle) * far, 0.7 + 0.3 * over, light, run > 0.93)
  }
}

export const LAWS: Readonly<Record<UniverseKind, Law>> = {
  spiral,
  planets,
  lattice,
  pulse,
  clouds,
  knot,
}
