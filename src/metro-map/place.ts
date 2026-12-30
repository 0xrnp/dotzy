import type { Point } from '../engine/geometry'
import type { Place, Plan, Sizes } from '../picture/stage'
import { cutEnds, drawHop, type MetroPlan } from './layout'
import { around, type Box, type NamedMark, placeNames } from './names'
import type { MetroStation, Track } from './read'

/** Pixels that a mark is larger than the lines it covers. */
export const MARK = 14
/** The mark of a station with one line. */
export const DOT = 12
/** Pixels between two places of the grid. */
const LEAST = 52
const MOST = 88
/** It grows by this much, up to so many times, for as long as names lie on something. */
const MORE = 14
const TIMES = 5
/** From so many stations on, the first try has to do. */
const MANY = 250
/** Room for names on both sides, and around everything. */
const SIDES = 180
const EDGE = 10

export const nameId = (station: string) => `name ${station}`
export const markId = (station: string) => `mark ${station}`
export const tagId = (line: string) => `line ${line}`
export const hopKey = (line: string, hop: number) => `${hop} ${line}`

/** Puts a map into pixels, as wide as the page lets it be, and wider when names need the room. */
export function placeMap(
  stations: readonly MetroStation[],
  tracks: readonly Track[],
  plan: MetroPlan,
): Place {
  const left = stations.reduce((least, { x }) => Math.min(least, x), Number.POSITIVE_INFINITY)
  const wide = stations.reduce((most, { x }) => Math.max(most, x - left), 1)
  const named = tracks.filter(({ stops }) => stops.length > 0)

  const draw = (sizes: Sizes, unit: number): { plan: Plan; clashes: number } => {
    const boxes = new Map<string, Box>()
    for (const { id, x, y } of stations) {
      const mark = plan.marks.get(id)
      if (!mark) continue
      const extra = mark.lines.length > 1 ? MARK : DOT
      const middle: Point = [x * unit + mark.middle[0], y * unit + mark.middle[1]]
      boxes.set(id, around(middle, mark.width + extra, mark.height + extra))
    }
    const paths = new Map<string, readonly Point[]>()
    for (const { line, stops } of tracks)
      for (const [hop, passes] of (plan.hops.get(line.id) ?? []).entries()) {
        const [from, to] = [boxes.get(stops[hop] ?? ''), boxes.get(stops[hop + 1] ?? '')]
        if (from && to) paths.set(hopKey(line.id, hop), cutEnds(drawHop(passes, unit), from, to))
      }
    const marks: NamedMark[] = [...boxes].map(([id, box]) => {
      return { id: nameId(id), boxes: [box], name: sizes.node(nameId(id)) }
    })
    for (const { line, stops } of named) {
      const ends = [...new Set([stops.at(-1), stops[0]])]
      const beside = ends.flatMap((id) => boxes.get(id ?? '') ?? [])
      marks.push({ id: tagId(line.id), boxes: beside, name: sizes.node(tagId(line.id)) })
    }
    const { places, clashes } = placeNames(marks, [...paths.values()])

    const nodes = new Map(places)
    const all = {
      left: Number.POSITIVE_INFINITY,
      top: Number.POSITIVE_INFINITY,
      right: Number.NEGATIVE_INFINITY,
      bottom: Number.NEGATIVE_INFINITY,
    }
    const cover = (box: Box) => {
      all.left = Math.min(all.left, box.left)
      all.top = Math.min(all.top, box.top)
      all.right = Math.max(all.right, box.right)
      all.bottom = Math.max(all.bottom, box.bottom)
    }
    for (const [id, box] of boxes) {
      nodes.set(markId(id), [(box.left + box.right) / 2, (box.top + box.bottom) / 2])
      cover(box)
    }
    for (const { id, name } of marks) {
      const at = places.get(id)
      if (at) cover(around(at, name.width, name.height))
    }
    for (const path of paths.values()) for (const point of path) cover(around(point, 10, 10))
    const [x0, y0] = [EDGE - all.left, EDGE - all.top]
    const move = ([x, y]: Point): Point => [Math.round(x + x0), Math.round(y + y0)]
    return {
      clashes,
      plan: {
        width: Math.ceil(all.right + x0 + EDGE),
        height: Math.ceil(all.bottom + y0 + EDGE),
        nodes: new Map([...nodes].map(([id, point]) => [id, move(point)])),
        paths: new Map(
          [...paths].map(([key, path]) => [key, path.map(([x, y]): Point => [x + x0, y + y0])]),
        ),
      },
    }
  }

  let last: { key: string; plan: Plan } | undefined
  return (sizes, room) => {
    if (stations.length === 0)
      return { width: room, height: 40, nodes: new Map(), paths: new Map() }
    const names = [
      ...stations.map(({ id }) => sizes.node(nameId(id))),
      ...named.map(({ line }) => sizes.node(tagId(line.id))),
    ]
    // The drawing asks after every render, and almost always nothing is different.
    const key = JSON.stringify([room, names])
    if (last?.key === key) return last.plan
    const unit = Math.min(MOST, Math.max(LEAST, Math.floor((room - SIDES) / wide)))
    let best = draw(sizes, unit)
    if (stations.length < MANY)
      for (let i = 1; i <= TIMES && best.clashes > 0; i++) {
        const next = draw(sizes, unit + i * MORE)
        if (next.clashes < best.clashes) best = next
      }
    last = { key, plan: best.plan }
    return best.plan
  }
}
