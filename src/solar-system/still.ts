import { Eye } from '../dot-globe/sphere'
import { FINE, pathsOf, type StillDot, type StillDots } from '../dot-morph/still'
import type { Tone } from '../engine/wire'
import { extent, type Pen, Picture, type View } from './picture'
import type { Planet } from './system'

/** How it is seen at first: a little from the side, and from above. */
export const FIRST = { yaw: 0.3, pitch: 0.5 }

/**
 * Pixels of the outermost orbit in a box of this size, and where the sun is in it. What is near is
 * larger, so an orbit goes further under the sun than over it.
 */
export function fitIn(width: number, height: number, pitch: number) {
  const { over, under } = extent(pitch)
  const radius = Math.min(width * 0.44, (height * 0.9) / Math.max(0.7, over + under))
  return { radius, x: width / 2, y: height / 2 - ((under - over) / 2) * radius }
}

export const STILL = { width: 720, height: 405 }
export const STILL_BOX = `0 0 ${STILL.width * FINE} ${STILL.height * FINE}`

/** The first picture as paths of dots, one path for all that look the same, for a page without scripts. */
export function stillOf(planets: readonly Planet[], belt: boolean, light: Tone): StillDots[] {
  let dots: StillDot[] = []
  const pen: Pen = {
    dot: (x, y, size, strength, tone) => {
      if (strength > 0.05) dots.push({ x, y, size, strength, tone })
    },
    clear: (x, y, radius) => {
      dots = dots.filter((dot) => Math.hypot(dot.x - x, dot.y - y) > radius)
    },
  }
  const eye = new Eye()
  eye.look(FIRST.yaw, FIRST.pitch)
  const { width, height } = STILL
  const view: View = {
    eye,
    seen: '',
    ...fitIn(width, height, FIRST.pitch),
    zoom: 1,
    time: 0,
    planets,
    belt,
    lit: () => 0,
    alone: 0,
    chosen: null,
    light,
  }
  new Picture().draw(view, pen)
  return pathsOf(dots)
}
