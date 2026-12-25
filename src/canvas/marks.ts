import { spotAt } from '../engine/geometry'
import { type Painter, smooth } from '../engine/painters/shared'
import type { Attach, Side } from './way'

/**
 * What is drawn at an end of a link.
 *
 * - `arrow`: the link leads here
 * - `one`: exactly one
 * - `optional`: one or none
 * - `many`: one or more
 * - `any`: any number, also none
 */
export type CanvasEnd = 'arrow' | 'one' | 'optional' | 'many' | 'any'

/** Away from the box, and along its edge. */
const turn = (side: Side, far: number, aside: number): readonly [number, number] => {
  switch (side) {
    case 'left':
      return [-far, aside]
    case 'right':
      return [far, aside]
    case 'top':
      return [aside, -far]
    case 'bottom':
      return [aside, far]
  }
}

/** Draws in the colour and strength that the context already has. */
export function drawEnd(
  ctx: CanvasRenderingContext2D,
  end: CanvasEnd,
  { x, y, side }: Attach,
  zoom: number,
): void {
  const spot = (far: number, aside: number) => {
    const [dx, dy] = turn(side, far, aside)
    return [(x + dx) * zoom, (y + dy) * zoom] as const
  }
  const line = (from: readonly [number, number], to: readonly [number, number]) => {
    ctx.moveTo(...from)
    ctx.lineTo(...to)
  }
  const bar = (far: number) => line(spot(far, 4.5), spot(far, -4.5))
  ctx.lineCap = 'butt'
  ctx.lineJoin = 'miter'
  ctx.beginPath()
  if (end === 'arrow') {
    ctx.moveTo(...spot(0, 0))
    ctx.lineTo(...spot(9, 4.5))
    ctx.lineTo(...spot(9, -4.5))
    ctx.closePath()
    ctx.fill()
    return
  }
  if (end === 'many' || end === 'any') {
    line(spot(0, 5.5), spot(9, 0))
    line(spot(0, -5.5), spot(9, 0))
    line(spot(0, 0), spot(9, 0))
  }
  if (end === 'one') bar(4)
  if (end === 'one') bar(8)
  if (end === 'many') bar(12)
  if (end === 'optional') bar(4)
  ctx.stroke()
  if (end === 'any' || end === 'optional') {
    ctx.beginPath()
    ctx.arc(...spot(end === 'any' ? 12.5 : 10, 0), 3.5 * zoom, 0, Math.PI * 2)
    ctx.stroke()
  }
}

/** Only the light that runs along a wire, as `stipple` draws it. Its strands are drawn elsewhere. */
export const drawTraffic: Painter = (ctx, { track, value, options, phase, light }, palette) => {
  const traffic = value.flow * (1 - value.snap)
  if (!track?.length || traffic < 0.02) return
  const { length } = track
  const spot = { x: 0, y: 0, nx: 0, ny: 0 }
  const count = Math.max(1, Math.round(length / options.every))
  ctx.fillStyle = palette.solid(light)
  for (let j = 0; j < count; j++) {
    const p = ((phase + j / count) % 1) * length
    const alpha = traffic * smooth(p / 18) * smooth((length - p) / 18)
    for (let tail = 0; tail < 6 && p >= tail * 3.2; tail++) {
      spotAt(track, p - tail * 3.2, spot)
      const size = (2.6 - tail * 0.3) * 1.1
      ctx.globalAlpha = alpha * (1 - tail / 6)
      ctx.fillRect(spot.x - size / 2, spot.y - size / 2, size, size)
    }
  }
}
