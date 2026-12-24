import type { Signal } from '../engine/signal'
import type { PlotStyle } from './plot'

/**
 * Lines differ in colour, and also in strands and dashes, so they can be told apart without colour.
 * The dashes alone are enough, because a look may draw every number of strands the same. After
 * five they repeat.
 */
const FIRST: PlotStyle = { strands: 3, tone: 'accent' }
const STYLES: readonly PlotStyle[] = [
  FIRST,
  { strands: 2, tone: 'series2', dash: [24, 9] },
  { strands: 1, tone: 'series3', dash: [3, 6] },
  { strands: 2, tone: 'series4', dash: [18, 7, 3, 7] },
  { strands: 3, tone: 'series5', dash: [8, 8] },
]

/** Bars and swatches have as many patterns, by number, in chart.css. */
export const markOf = (index: number) => index % STYLES.length
export const styleOf = (index: number) => STYLES[markOf(index)] ?? FIRST

export const SIGNAL_LABELS: Partial<Record<Signal, string>> = {
  live: 'live',
  busy: 'loading',
  done: 'done',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'off',
}
