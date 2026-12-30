import type { Point } from '../engine/geometry'
import type { MetroStation, Track } from './read'

const ARROWS: Readonly<Record<string, Point>> = {
  ArrowRight: [1, 0],
  ArrowLeft: [-1, 0],
  ArrowDown: [0, 1],
  ArrowUp: [0, -1],
}
/** A little more than 45 degrees, so that everything beside a station is in reach of some arrow. */
const WIDE = Math.cos(0.8)

/**
 * The station that an arrow key leads to: the next one on a line that goes that way, or the nearest
 * one there when no line does.
 */
export function stationAt(
  key: string,
  from: string,
  stations: readonly MetroStation[],
  tracks: readonly Track[],
): string | undefined {
  const arrow = ARROWS[key]
  const here = stations.find(({ id }) => id === from)
  if (!arrow || !here) return undefined
  const beside = new Set(
    tracks.flatMap(({ stops }) =>
      stops.flatMap((stop, i) => (stop === from ? [stops[i - 1], stops[i + 1]] : [])),
    ),
  )
  const seen = stations.flatMap(({ id, x, y }) => {
    const [dx, dy] = [x - here.x, y - here.y]
    const far = Math.hypot(dx, dy)
    const straight = far > 0 ? (dx * arrow[0] + dy * arrow[1]) / far : 0
    return straight >= WIDE ? [{ id, far, straight }] : []
  })
  const next = seen
    .filter(({ id }) => beside.has(id))
    .sort((a, b) => b.straight - a.straight || a.far - b.far)
  const near = seen.toSorted((a, b) => a.far / a.straight - b.far / b.straight)
  return (next[0] ?? near[0])?.id
}
