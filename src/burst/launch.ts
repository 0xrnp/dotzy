import type { Point } from '../engine/geometry'
import { noise } from '../engine/painters/shared'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { outline } from './outline'

const SVG = 'http://www.w3.org/2000/svg'
/** Pixels between two dots when they are furthest apart. */
const APART = 12
/** Longer than `--dz-move-burst`, also when the page has set another. */
const GONE = 1500

interface Flight {
  start: Point
  end: Point
  /** Radius of the dot at first. */
  size: number
}

/** Where every dot leaves from and flies to. */
export function flights(width: number, height: number, corner: number): Flight[] {
  const ring = (reach: number, size: number, spread: number): Flight[] => {
    const around = 2 * (width + height) + 2 * Math.PI * reach
    const count = Math.min(90, Math.max(12, Math.round(around / APART)))
    const starts = outline(width, height, corner, 1, count)
    const ends = outline(width, height, corner, reach, count)
    return ends.map(([x, y], i) => {
      const [fromX, fromY] = starts[i] ?? [x, y]
      const share = 1 - spread * noise(i * 5.3 + reach)
      return {
        start: [fromX, fromY],
        end: [fromX + (x - fromX) * share, fromY + (y - fromY) * share],
        size,
      }
    })
  }
  // A clear ring, and finer dots that some way behind it lose themselves.
  return [...ring(26, 2.1, 0), ...ring(17, 1.3, 0.7)]
}

const cornerOf = (element: Element, width: number): number => {
  const { borderTopLeftRadius } = getComputedStyle(element)
  const size = Number.parseFloat(borderTopLeftRadius) || 0
  return borderTopLeftRadius.includes('%') ? (size / 100) * width : size
}

/** Lets a ring of dots leave an element. It lies over the page, so nothing moves or cuts it off. */
export function launch(element: Element, home: Element, color: Tone): void {
  const { left, top, width, height } = element.getBoundingClientRect()
  if (width === 0 || height === 0) return
  const svg = document.createElementNS(SVG, 'svg')
  svg.classList.add('dz-burst-dots')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.color = cssColor(color)
  for (const { start, end, size } of flights(width, height, cornerOf(element, width))) {
    const dot = document.createElementNS(SVG, 'circle')
    dot.setAttribute('r', String(size))
    dot.style.setProperty('--dz-from', `${start[0].toFixed(1)}px ${start[1].toFixed(1)}px`)
    dot.style.setProperty('--dz-to', `${end[0].toFixed(1)}px ${end[1].toFixed(1)}px`)
    svg.append(dot)
  }
  home.append(svg)
  // Not always the corner of the window: inside something transformed, it is that thing's corner.
  const origin = svg.getBoundingClientRect()
  svg.style.translate = `${left - origin.left}px ${top - origin.top}px`
  setTimeout(() => svg.remove(), GONE)
}
