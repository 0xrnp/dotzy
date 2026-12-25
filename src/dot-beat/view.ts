import type { Brush } from './brush'
import type { Sound } from './ear'

/** One way to show a sound. */
export interface View {
  resize(width: number, height: number): void
  /** Moves on. Returns true while something still moves that no sound is needed for. */
  step(sound: Sound, dt: number): boolean
  draw(sound: Sound, brush: Brush): void
  /** For those who want no movement: a still picture that fills with dots as it gets louder. */
  gauge(level: number, brush: Brush): void
}

/** The same dot is always as uneven, so that it never flickers. */
export const chance = (seed: number): number => {
  const at = Math.sin(seed * 127.1 + 311.7) * 43_758.5453
  return at - Math.floor(at)
}

export const clamp = (value: number): number => Math.max(0, Math.min(1, value))

/** Between two bands, for a dot that is not exactly at one. */
export function bandAt(bands: Float32Array, share: number): number {
  const at = clamp(share) * (bands.length - 1)
  const low = Math.floor(at)
  const from = bands[low] ?? 0
  return from + ((bands[low + 1] ?? from) - from) * (at - low)
}
