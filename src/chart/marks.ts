import type { CSSProperties } from 'react'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import type { ChartSeries } from './model'
import type { PlotStyle } from './plot'

/**
 * Lines differ in colour, and also in strands and dashes, so they can be told apart without colour.
 * The dashes alone are enough. After five they repeat.
 */
const FIRST: PlotStyle = { strands: 3 }
const STYLES: readonly PlotStyle[] = [
  FIRST,
  { strands: 2, color: 'series2', dash: [24, 9] },
  { strands: 1, color: 'series3', dash: [3, 6] },
  { strands: 2, color: 'series4', dash: [18, 7, 3, 7] },
  { strands: 3, color: 'series5', dash: [8, 8] },
]

/** Bars and swatches have as many patterns, by number, in chart.css. */
export const markOf = (index: number) => index % STYLES.length
/** The first one has the colour of what it says: `live`, `busy` and `done` are tones as well. */
export function colorOf(index: number, { color, signal }: ChartSeries): Tone | undefined {
  const works = signal === 'live' || signal === 'busy' || signal === 'done'
  return color ?? (markOf(index) === 0 && works ? signal : undefined)
}
export function styleOf(index: number, color?: Tone): PlotStyle {
  const style = STYLES[markOf(index)] ?? FIRST
  return color ? { ...style, color } : style
}
/** The same colour for what CSS draws. */
export const toneOf = (color: Tone | undefined) =>
  color ? ({ '--dz-chart-tone': cssColor(color) } as CSSProperties) : undefined

export const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  live: 'live',
  busy: 'loading',
  done: 'done',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'off',
}
