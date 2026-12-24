import type { Point } from '../engine/geometry'
import { bend, leave, type Size } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export interface Move {
  key: string
  from: string
  to: string
}

const EDGE = 12
const AWAY = 4
/** Shortest piece of a wire that stays visible on both sides of a label that stands on it. */
const WIRE = 40
/** How far the wires of two states that lead to each other bend apart. */
const BEND = 52
/** Height of a wire that comes back to its own state. */
const LOOP = 44
/** The circle is this much wider than high. */
const FLAT = 2
const RADII = { from: 64, to: 480, step: 8 }
/** The circle is at least this high when there is room, so the wires can show their curves. */
const ROOMY = 120
/** How much further out a wire at the side of a column may go, to pass the labels there. */
const PUSHES = [0, 20, 40, 60]
/** Widths count in steps this large, so a counter in a state does not move all the others. */
const STEP = 40

type Places = ReadonlyMap<string, Point>
interface Drawing {
  at: Places
  paths: Map<string, readonly Point[]>
  labels: Map<string, Point>
}

const overlap = (a: Point, one: Size, b: Point, other: Size, gap: number) =>
  Math.abs(a[0] - b[0]) < (one.width + other.width) / 2 + gap &&
  Math.abs(a[1] - b[1]) < (one.height + other.height) / 2 + gap
const DOT: Size = { width: 0, height: 0 }

/**
 * States on a circle, clockwise from the top left. It is as small as its labels allow, but
 * not cramped when there is room. In a narrow
 * box they stand in a column, and only when that does not fit either the picture gets too wide.
 */
export function arrangeMachine(
  states: readonly string[],
  moves: readonly Move[],
  sizes: Sizes,
  room: number,
): Plan {
  const box = new Map(states.map((id) => [id, sizes.node(id)]))
  const boxOf = (id: string) => box.get(id) ?? DOT
  const roomFor = (id: string) => {
    const { width, height } = boxOf(id)
    return { width: Math.ceil(width / STEP) * STEP, height }
  }
  const answered = ({ from, to }: Move) =>
    moves.some((other) => other.from === to && other.to === from)

  const circle = (rx: number, ry: number): Places =>
    new Map(
      states.map((id, i): [string, Point] => {
        if (states.length === 1) return [id, [0, 0]]
        const angle = (-0.5 + (2 * i - 1) / states.length) * Math.PI
        return [id, [Math.cos(angle) * rx, Math.sin(angle) * ry]]
      }),
    )
  const column = (gap: number): Places => {
    const middle = (states.length - 1) / 2
    return new Map(states.map((id, i): [string, Point] => [id, [0, (i - middle) * gap]]))
  }
  const widest = Math.max(0, ...states.map((id) => roomFor(id).width))
  const order = new Map(states.map((id, i) => [id, i]))

  /** `push` moves the wires at the side of a column further out. Without it this is a circle. */
  const draw = (at: Places, push?: number): Drawing => {
    const stacked = push !== undefined
    const paths: Drawing['paths'] = new Map()
    const labels: Drawing['labels'] = new Map()
    for (const move of moves) {
      const [a, b] = [at.get(move.from), at.get(move.to)]
      if (!a || !b) continue
      const label = sizes.label(move.key)
      const over = Math.abs((order.get(move.from) ?? 0) - (order.get(move.to) ?? 0)) - 1
      if (stacked && over > 0) {
        // Past the states between them: down on the right, up on the left.
        const side = b[1] > a[1] ? 1 : -1
        const start: Point = [side * (boxOf(move.from).width / 2 + AWAY), a[1]]
        const end: Point = [side * (boxOf(move.to).width / 2 + AWAY), b[1]]
        const peak = side * (widest / 2 + push + Math.max(4 + 16 * over, label.width / 2 + 5))
        const top: Point = [2 * peak - (start[0] + end[0]) / 2, (a[1] + b[1]) / 2]
        paths.set(move.key, bend(start, top, end))
        labels.set(move.key, [peak, top[1]])
        continue
      }
      if (stacked && over < 0 && ![states[0], states.at(-1)].includes(move.from)) {
        const start = boxOf(move.from).width / 2 + AWAY
        const top: Point = [start + LOOP, a[1]]
        const half = (side: number) =>
          bend([start, a[1] + side * 9], [top[0], a[1] + side * 20], top)
        paths.set(move.key, [...half(-1), ...half(1).toReversed()])
        labels.set(move.key, [top[0] + 5 + label.width / 2, a[1]])
        continue
      }
      if (move.from === move.to) {
        const up = a[1] <= 0 ? -1 : 1
        const base = a[1] + up * (boxOf(move.from).height / 2 + AWAY)
        const top: Point = [a[0], base + up * LOOP]
        const half = (side: number) =>
          bend([a[0] + side * 13, base], [a[0] + side * 24, top[1]], top)
        paths.set(move.key, [...half(-1), ...half(1).toReversed()])
        labels.set(move.key, [a[0], top[1] + up * (5 + label.height / 2)])
        continue
      }
      const far = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
      const [nx, ny] = [(b[1] - a[1]) / far, (a[0] - b[0]) / far]
      const aside = answered(move) ? BEND : 0
      const middle: Point = [(a[0] + b[0]) / 2 + nx * aside, (a[1] + b[1]) / 2 + ny * aside]
      const path = bend(
        leave(a, boxOf(move.from), middle, AWAY),
        middle,
        leave(b, boxOf(move.to), middle, AWAY),
      )
      paths.set(move.key, path)
      const [x, y] = path[Math.floor(path.length / 2)] ?? middle
      // One of a pair stands on the outside of its wire, a single one on the wire itself.
      const out = aside ? (Math.abs(nx) * label.width + Math.abs(ny) * label.height) / 2 + 3 : 0
      labels.set(move.key, [x + nx * out, y + ny * out])
    }
    return { at, paths, labels }
  }

  const fits = ({ at, paths, labels }: Drawing) => {
    const boxes = states.map((id): [Point, Size] => [at.get(id) ?? [0, 0], roomFor(id)])
    const texts = [...labels].map(([key, spot]) => ({ key, spot, size: sizes.label(key) }))
    return (
      boxes.every(([a, one], i) =>
        boxes.slice(i + 1).every(([b, other]) => !overlap(a, one, b, other, EDGE)),
      ) &&
      texts.every(
        ({ key, spot, size }, i) =>
          boxes.every(([a, one]) => !overlap(spot, size, a, one, 2)) &&
          texts.slice(i + 1).every((other) => !overlap(spot, size, other.spot, other.size, 4)) &&
          [...paths].every(
            ([other, path]) =>
              other === key || path.every((point) => !overlap(spot, size, point, DOT, 2)),
          ),
      ) &&
      moves.every((move) => {
        const path = paths.get(move.key)
        const [first, last] = [path?.[0], path?.at(-1)]
        if (!first || !last || move.from === move.to || answered(move)) return true
        const far = Math.hypot(last[0] - first[0], last[1] - first[1])
        const { width, height } = sizes.label(move.key)
        const across = Math.min(
          width / (Math.abs(last[0] - first[0]) / far),
          height / (Math.abs(last[1] - first[1]) / far),
        )
        return far >= across + 2 * WIRE
      })
    )
  }

  /** The edges of everything that is drawn. */
  const reach = ({ at, paths, labels }: Drawing) => {
    const all: [Point, Size][] = [
      ...[...at].map(([id, point]): [Point, Size] => [point, roomFor(id)]),
      ...[...labels].map(([key, point]): [Point, Size] => [point, sizes.label(key)]),
      ...[...paths.values()].flat().map((point): [Point, Size] => [point, DOT]),
    ]
    return {
      left: Math.min(...all.map(([[x], { width }]) => x - width / 2)),
      right: Math.max(...all.map(([[x], { width }]) => x + width / 2)),
      top: Math.min(...all.map(([[, y], { height }]) => y - height / 2)),
      bottom: Math.max(...all.map(([[, y], { height }]) => y + height / 2)),
    }
  }

  const find = (): Drawing => {
    const sizesOf = Array.from(
      { length: (RADII.to - RADII.from) / RADII.step },
      (_, i) => RADII.from + i * RADII.step,
    )
    const roomy = sizesOf.filter((ry) => ry >= ROOMY)
    const smaller = sizesOf.filter((ry) => ry < ROOMY).toReversed()
    const round = [...roomy, ...smaller].map((ry) => () => draw(circle(ry * FLAT, ry)))
    const upright = PUSHES.flatMap((push) => sizesOf.map((gap) => () => draw(column(gap), push)))
    const inside = (drawing: Drawing) => {
      const { left, right } = reach(drawing)
      return right - left + 2 * EDGE <= room
    }
    for (const make of [...round, ...upright]) {
      const drawing = make()
      if (inside(drawing) && fits(drawing)) return drawing
    }
    // Nothing fits, so the box scrolls, and then as little as possible.
    for (const ry of sizesOf) {
      const drawing = draw(circle(ry * FLAT, ry))
      if (fits(drawing)) return drawing
    }
    return draw(circle(RADII.to * FLAT, RADII.to))
  }

  // Everything moves so that the leftmost and the highest thing stand at the edge.
  const drawing = find()
  const { at, paths, labels } = drawing
  const { left, right, top, bottom } = reach(drawing)
  const width = Math.max(room, right - left + 2 * EDGE)
  const shift = ([x, y]: Point): Point => [x + (width - left - right) / 2, y - top + EDGE]
  return {
    width,
    height: bottom - top + 2 * EDGE,
    nodes: new Map([...at].map(([id, point]) => [id, shift(point)])),
    paths: new Map([...paths].map(([key, path]) => [key, path.map(shift)])),
    labels: new Map([...labels].map(([key, point]) => [key, shift(point)])),
  }
}
