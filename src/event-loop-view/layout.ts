import type { Point } from '../engine/geometry'
import { bend } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'
import { AREAS, type Area, WAYS, type Way } from './ways'

export const headKey = (area: Area | 'output') => `head ${area}`
export const itemKey = (name: string) => `item ${name}`
export const OUTPUT = 'output'

/** The names in each area that are drawn. The last one of the stack is on top. */
export type LoopShape = Readonly<Record<Area, readonly string[]>> & { hasOutput: boolean }

/** Space around the items of an area and between them, as in the CSS. */
const PAD = 7
const GAP = 6
const EDGE = 8
const AWAY = 7
/** How far beside the areas the inner wires and the outer ones run. */
const LANES = { inner: 22, outer: 37 }
/** Room beside a wire, so that what runs along it is not cut off at the edge. */
const WIDEST = 45
/** Between an area and the name of the next one. */
const APART = 20
/** Two wires that meet at the same side stay this far from the middle. */
const BESIDE = 9

const LANE: Record<Way, { side: 'left' | 'right'; lane: keyof typeof LANES }> = {
  'run microtask': { side: 'left', lane: 'inner' },
  'run task': { side: 'left', lane: 'outer' },
  'add microtask': { side: 'right', lane: 'inner' },
  'hand over': { side: 'right', lane: 'outer' },
  'add task': { side: 'right', lane: 'inner' },
}

/** The areas below each other. What runs next goes up on the left, what is new goes down on the right. */
export function arrangeLoop(
  shape: LoopShape,
  sizes: Sizes,
  item: { width: number; height: number },
): Plan {
  const boxes = new Map(AREAS.map((area) => [area, sizes.node(area)]))
  const sizeOf = (area: Area) => boxes.get(area) ?? { width: 0, height: 0 }
  const inner = Math.max(...AREAS.map((area) => sizeOf(area).width))
  const beside = LANES.outer + Math.min(WIDEST, item.width / 2)
  const left = beside
  const nodes = new Map<string, Point>()
  let y = 0
  for (const area of AREAS) {
    const head = sizes.node(headKey(area))
    const { width, height } = sizeOf(area)
    // The stack is one item wide, and stands in the middle above the others.
    const start = area === 'stack' ? left + (inner - width) / 2 : left
    nodes.set(headKey(area), [start + head.width / 2, y + head.height / 2])
    y += head.height + 5
    nodes.set(area, [start + width / 2, y + height / 2])
    shape[area].forEach((name, i) => {
      const along = PAD + i * ((area === 'stack' ? item.height : item.width) + GAP)
      nodes.set(
        itemKey(name),
        area === 'stack'
          ? [start + width / 2, y + height - along - item.height / 2]
          : [start + along + item.width / 2, y + height / 2],
      )
    })
    y += height + APART
  }

  const paths = new Map<string, readonly Point[]>()
  for (const { key, from, to } of WAYS) {
    const { side, lane } = LANE[key]
    const sign = side === 'left' ? -1 : 1
    const end = (area: Area): Point => {
      const [x, middle] = nodes.get(area) ?? [0, 0]
      // The outer wire is the one that is further away on the other end, so it is above on the stack.
      const shift =
        area === 'stack'
          ? lane === 'outer'
            ? -BESIDE
            : BESIDE
          : area === 'waiting'
            ? lane === 'outer'
              ? BESIDE
              : -BESIDE
            : 0
      return [x + sign * (sizeOf(area).width / 2 + AWAY), middle + shift]
    }
    const [a, b] = [end(from), end(to)]
    const x = side === 'left' ? left - LANES[lane] : left + inner + LANES[lane]
    const turn = Math.sign(b[1] - a[1]) * Math.min(Math.abs(b[1] - a[1]) / 2, 24)
    paths.set(key, [
      ...bend(a, [x, a[1]], [x, a[1] + turn]),
      ...bend([x, b[1] - turn], [x, b[1]], b),
    ])
  }

  const width = left + inner + beside
  if (shape.hasOutput) {
    const [head, output] = [sizes.node(headKey('output')), sizes.node(OUTPUT)]
    nodes.set(headKey('output'), [left + head.width / 2, y + head.height / 2])
    y += head.height
    nodes.set(OUTPUT, [left + output.width / 2, y + output.height / 2])
    y += output.height + APART
  }
  return { width, height: y - APART + EDGE, nodes, paths }
}
