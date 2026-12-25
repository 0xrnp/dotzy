import type { Tone } from '../engine/wire'

/** Colours at the most, so that the number of each fits in one byte. */
const MOST = 240

/** A tone for each colour, in steps that are as fine as there is room for in the list of a scene. */
export function tonesOf(colors: readonly { red: number; green: number; blue: number }[]): Tone[] {
  for (let step = 4; ; step *= 2) {
    const near = (n: number) => Math.min(255, Math.round(n / step) * step)
    const tones = colors.map(
      ({ red, green, blue }) => `rgb(${near(red)} ${near(green)} ${near(blue)})`,
    )
    if (step > 200 || new Set(tones).size <= MOST) return tones
  }
}
