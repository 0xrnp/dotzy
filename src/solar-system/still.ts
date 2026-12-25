import { Eye } from '../dot-globe/sphere'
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

/** Units for a pixel, so that whole numbers are fine enough. */
const FINE = 2
export const STILL = { width: 720, height: 405 }
export const STILL_BOX = `0 0 ${STILL.width * FINE} ${STILL.height * FINE}`

export interface StillDots {
  key: string
  tone: Tone
  strength: number
  size: number
  path: string
}

/** The first picture as paths of dots, one path for all that look the same, for a page without scripts. */
export function stillOf(planets: readonly Planet[], belt: boolean, light: Tone): StillDots[] {
  let dots: { x: number; y: number; size: number; strength: number; tone: Tone }[] = []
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

  const groups = new Map<string, StillDots & { x: number; y: number }>()
  for (const { x, y, size, strength, tone } of dots) {
    const wide = Math.max(1, Math.round(size * 2)) / 2
    const strong = Math.max(1, Math.round(strength * 5)) / 5
    const key = `${tone} ${strong} ${wide}`
    const group = groups.get(key) ?? {
      key,
      tone,
      strength: strong,
      size: wide * FINE,
      path: '',
      x: 0,
      y: 0,
    }
    const [px, py] = [Math.round(x * FINE), Math.round(y * FINE)]
    // Steps from one to the next are shorter than places.
    group.path += `m${px - group.x} ${py - group.y}h0`
    group.x = px
    group.y = py
    groups.set(key, group)
  }
  return [...groups.values()].map(({ key, tone, strength, size, path }) => ({
    key,
    tone,
    strength,
    size,
    path,
  }))
}
