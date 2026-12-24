import type { Palette } from '../palette'
import type { Wire } from '../wire'

/** Draws one wire. This is the part of a look that CSS cannot express. */
export type Painter = (ctx: CanvasRenderingContext2D, wire: Wire, palette: Palette) => void

export const clamp = (n: number) => Math.min(1, Math.max(0, n))
export const smooth = (n: number) => {
  const t = clamp(n)
  return t * t * (3 - 2 * t)
}
/** The same input always gives the same number, so marks never flicker. */
export const noise = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453
  return s - Math.floor(s)
}
/** Drop of a broken end: falls, swings, then rests. */
export const droop = (wire: Wire) =>
  wire.value.snap * wire.options.sag * (1 - Math.exp(-4.2 * wire.age) * Math.cos(8.5 * wire.age))
