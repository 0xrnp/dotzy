import type { Track } from './geometry'
import type { Wire } from './wire'

/** An area of the drawing, in CSS pixels. */
export type Area = readonly [left: number, top: number, right: number, bottom: number]

/** With fewer wires, finding out what changed costs as much as drawing them all. */
const FEW = 24
/** More areas than this are no cheaper than the whole. */
const MANY = 12

const boxes = new WeakMap<Track, Area>()

function boxOf(track: Track): Area {
  const known = boxes.get(track)
  if (known) return known
  let [left, top, right, bottom] = [Infinity, Infinity, -Infinity, -Infinity]
  for (const [x, y] of track.points) {
    left = Math.min(left, x)
    top = Math.min(top, y)
    right = Math.max(right, x)
    bottom = Math.max(bottom, y)
  }
  const box: Area = [left, top, right, bottom]
  boxes.set(track, box)
  return box
}

export const meet = (a: Area, b: Area) =>
  a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]

const join = (a: Area, b: Area): Area => [
  Math.min(a[0], b[0]),
  Math.min(a[1], b[1]),
  Math.max(a[2], b[2]),
  Math.max(a[3], b[3]),
]

/** Everything a wire can reach, except the sparks of one that breaks. */
export function reach(wire: Wire, track: Track | null = wire.track): Area | null {
  if (!track?.length) return null
  const { glow, sag, weight, strands, swell } = wire.options
  const room = 16 + glow + 2 * sag + strands * weight * (2 + swell)
  const [left, top, right, bottom] = boxOf(track)
  return [left - room, top - room, right + room, bottom + room]
}

/** All that decides how a wire is drawn. */
const lookOf = ({ track, value, options, light, rest, head, phase, clock, age }: Wire) =>
  [
    track,
    light,
    rest,
    head,
    value.lit,
    value.flow,
    value.snap,
    value.weave,
    value.bright,
    options.strands,
    value.flow > 0 ? phase : 0,
    value.weave > 0 ? clock : 0,
    value.snap > 0 ? age : 0,
  ] as const

/** Remembers what was drawn, so that one busy wire does not draw hundreds of still ones again. */
export class Changes {
  #drawn = new Map<Wire, ReturnType<typeof lookOf>>()

  /** For when the canvas is empty or the colours are new. */
  forget(): void {
    this.#drawn.clear()
  }

  /** The areas to draw again, none of them over another, or `null` for everything. */
  take(wires: readonly Wire[]): readonly Area[] | null {
    if (wires.length < FEW) return null
    const known = this.#drawn.size === wires.length
    let all = !known
    let changed = 0
    let areas: Area[] = []
    for (const wire of wires) {
      const before = this.#drawn.get(wire)
      const now = lookOf(wire)
      if (before && now.every((part, i) => part === before[i])) continue
      this.#drawn.set(wire, now)
      if (all) continue
      changed++
      all = !before || wire.value.snap > 0 || changed * 2 > wires.length
      for (const track of new Set([wire.track, before?.[0] ?? null])) {
        const area = reach(wire, track)
        if (area) areas = add(areas, area)
      }
      all ||= areas.length > MANY
    }
    // A wire that is gone leaves its place behind.
    if (this.#drawn.size > wires.length) {
      this.#drawn = new Map(wires.map((wire) => [wire, lookOf(wire)]))
      return null
    }
    return all ? null : areas
  }
}

function add(areas: readonly Area[], area: Area): Area[] {
  const apart: Area[] = []
  let whole = area
  for (const other of areas) {
    if (meet(other, whole)) whole = join(other, whole)
    else apart.push(other)
  }
  // The larger one may reach some that were apart before.
  return whole === area || apart.every((other) => !meet(other, whole))
    ? [...apart, whole]
    : add(apart, whole)
}
