import type { Point } from '../engine/geometry'
import type { Size } from '../picture/geometry'

export interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

export interface NamedMark {
  id: string
  /** What the name stands beside. The name of a line can go to either end of it. */
  boxes: readonly Box[]
  name: Size
}

/** From the first, which is taken when all are free. */
const SIDES: readonly (readonly [x: number, y: number])[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]
/** Pixels between a mark and its name. */
const GAP = 5
/** A line is about so wide, from its middle. */
const HALF = 5

export const around = ([x, y]: Point, width: number, height: number): Box => ({
  left: x - width / 2,
  top: y - height / 2,
  right: x + width / 2,
  bottom: y + height / 2,
})

const meets = (a: Box, b: Box) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom

/** Pixels of a straight line that are inside a box (Liang and Barsky, 1984). */
export function lengthInside([ax, ay]: Point, [bx, by]: Point, box: Box): number {
  let [from, to] = [0, 1]
  const [dx, dy] = [bx - ax, by - ay]
  for (const [step, room] of [
    [-dx, ax - box.left],
    [dx, box.right - ax],
    [-dy, ay - box.top],
    [dy, box.bottom - ay],
  ] as const) {
    if (step === 0) {
      if (room < 0) return 0
      continue
    }
    const at = room / step
    if (step < 0) from = Math.max(from, at)
    else to = Math.min(to, at)
  }
  return to > from ? (to - from) * Math.hypot(dx, dy) : 0
}

function boxAt(box: Box, name: Size, [x, y]: readonly [number, number]): Box {
  const slant = x !== 0 && y !== 0
  const reach = slant ? 1 : GAP
  const left =
    x > 0
      ? box.right + reach
      : x < 0
        ? box.left - reach - name.width
        : (box.left + box.right - name.width) / 2
  const top =
    y > 0
      ? box.bottom + reach
      : y < 0
        ? box.top - reach - name.height
        : (box.top + box.bottom - name.height) / 2
  return { left, top, right: left + name.width, bottom: top + name.height }
}

/** Things in squares, so that only what is near is asked. */
class Near<T> {
  readonly #cells = new Map<string, T[]>()
  readonly #size = 120
  #keys({ left, top, right, bottom }: Box): string[] {
    const keys: string[] = []
    for (let x = Math.floor(left / this.#size); x <= Math.floor(right / this.#size); x++)
      for (let y = Math.floor(top / this.#size); y <= Math.floor(bottom / this.#size); y++)
        keys.push(`${x},${y}`)
    return keys
  }
  add(box: Box, thing: T) {
    for (const key of this.#keys(box)) {
      const here = this.#cells.get(key)
      if (here) here.push(thing)
      else this.#cells.set(key, [thing])
    }
  }
  at(box: Box): Set<T> {
    return new Set(this.#keys(box).flatMap((key) => this.#cells.get(key) ?? []))
  }
}

/**
 * Chooses a side for every name, so that it lies on no line, no mark and no other name where that
 * can be avoided. `clashes` is how many still do.
 */
export function placeNames(
  marks: readonly NamedMark[],
  paths: readonly (readonly Point[])[],
): { places: Map<string, Point>; clashes: number } {
  const lines = new Near<readonly [Point, Point]>()
  for (const path of paths)
    for (const [i, to] of path.slice(1).entries()) {
      const from = path[i] ?? to
      const box = {
        left: Math.min(from[0], to[0]) - HALF,
        top: Math.min(from[1], to[1]) - HALF,
        right: Math.max(from[0], to[0]) + HALF,
        bottom: Math.max(from[1], to[1]) + HALF,
      }
      lines.add(box, [from, to])
    }
  const covered = new Near<Box>()
  for (const { boxes } of marks) for (const box of boxes) covered.add(box, box)

  // What lies under a name does not depend on the other names, so it is worked out once.
  const choices = marks.map((mark) => {
    const sides = SIDES.flatMap((side) => mark.boxes.map((box) => boxAt(box, mark.name, side)))
    const all = sides.map((box, i) => {
      const wide = {
        left: box.left - HALF,
        top: box.top - HALF + 2,
        right: box.right + HALF,
        bottom: box.bottom + HALF - 2,
      }
      let under = 0
      for (const [from, to] of lines.at(wide)) under += lengthInside(from, to, wide)
      for (const other of covered.at(box)) if (meets(box, other)) under += 40
      return { box, under, cost: under * 10 + i }
    })
    return { mark, all, free: all.filter(({ under }) => under === 0).length }
  })
  // Who has the least choice goes first.
  const order = choices.toSorted((a, b) => a.free - b.free)

  const taken = new Map<NamedMark, Box>()
  const names = new Near<NamedMark>()
  for (const { mark, all } of order) for (const { box } of all) names.add(box, mark)
  const others = (mark: NamedMark, box: Box) => {
    let count = 0
    for (const other of names.at(box)) {
      const place = other === mark ? undefined : taken.get(other)
      if (place && meets(box, place)) count++
    }
    return count
  }
  // Twice, because the first ones did not know where the last ones would go.
  for (let round = 0; round < 2; round++)
    for (const { mark, all } of order) {
      let best = all[0]
      let least = Number.POSITIVE_INFINITY
      for (const choice of all) {
        const cost = choice.cost + 400 * others(mark, choice.box)
        if (cost < least) [best, least] = [choice, cost]
      }
      if (best) taken.set(mark, best.box)
    }

  let clashes = 0
  const places = new Map<string, Point>()
  for (const { mark, all } of choices) {
    const box = taken.get(mark)
    if (!box) continue
    places.set(mark.id, [(box.left + box.right) / 2, (box.top + box.bottom) / 2])
    if (others(mark, box) > 0 || (all.find((one) => one.box === box)?.under ?? 0) > 0) clashes++
  }
  return { places, clashes }
}
