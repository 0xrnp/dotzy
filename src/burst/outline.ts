import { makeTrack, type Point, spotAt } from '../engine/geometry'

/**
 * Points at even distances around a box with rounded corners that is `away` pixels larger on every
 * side, from the middle of its top edge clockwise. The box itself begins at 0, 0.
 */
export function outline(
  width: number,
  height: number,
  corner: number,
  away: number,
  count: number,
): Point[] {
  const radius = Math.min(corner, width / 2, height / 2) + away
  const [left, right] = [radius - away, width + away - radius]
  const [top, bottom] = [radius - away, height + away - radius]
  const quarter = (x: number, y: number, from: number) =>
    Array.from({ length: 9 }, (_, i): Point => {
      const angle = from + (i / 8) * (Math.PI / 2)
      return [x + radius * Math.sin(angle), y - radius * Math.cos(angle)]
    })
  const middle: Point = [width / 2, -away]
  const track = makeTrack([
    middle,
    ...quarter(right, top, 0),
    ...quarter(right, bottom, Math.PI / 2),
    ...quarter(left, bottom, Math.PI),
    ...quarter(left, top, 1.5 * Math.PI),
    middle,
  ])
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  return Array.from({ length: count }, (_, i): Point => {
    spotAt(track, (track.length * i) / count, spot)
    return [spot.x, spot.y]
  })
}
