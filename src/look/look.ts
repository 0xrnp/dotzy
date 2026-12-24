import { line } from '../engine/painters/line'
import type { Painter } from '../engine/painters/shared'
import { stipple } from '../engine/painters/stipple'

/**
 * A look is a design system: a name that its CSS variables hang on
 * (`[data-ww-look='name']`), and a painter for what CSS cannot draw.
 */
export interface Look {
  name: string
  painter: Painter
}

/** Stippled strands, mono type, square corners. */
export const wireLook: Look = { name: 'wire', painter: stipple }

/** One clean line, system type, rounded corners. */
export const lineLook: Look = { name: 'line', painter: line }
