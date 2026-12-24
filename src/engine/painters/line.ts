import { type Spot, spotAt } from '../geometry'
import { clamp, droop, type Painter, smooth } from './shared'

const spot: Spot = { x: 0, y: 0, nx: 0, ny: 0 }

/** One clean line: thick when it is needed, thin when one of several will do, dotted when optional. */
export const line: Painter = (ctx, wire, palette) => {
  const { track, value, options } = wire
  if (!track?.length) return
  const { length } = track
  const middle = length * options.breakAt
  const lit = value.lit * length
  const drop = droop(wire)
  const hole = value.snap * options.gap

  const stroke = (from: number, to: number, color: string, alpha: number, width: number) => {
    if (to - from < 0.5) return
    ctx.beginPath()
    for (let p = from; ; p = Math.min(to, p + 3)) {
      spotAt(track, p, spot)
      const near = p < middle
      const reach = clamp(near ? p / middle : (length - p) / (length - middle)) ** 2.4
      const wave =
        2.6 *
        value.weave *
        smooth(p / 16) *
        smooth((length - p) / 16) *
        Math.sin(p / 7 - wire.clock * 5)
      const x = spot.x + spot.nx * wave
      const y = spot.y + spot.ny * wave + drop * reach * (near ? 1 : 0.8)
      if (p === from) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
      if (p >= to) break
    }
    ctx.strokeStyle = color
    ctx.globalAlpha = alpha
    ctx.lineWidth = width
    ctx.stroke()
  }
  /** Leaves the gap out when the wire is broken. */
  const span = (from: number, to: number, color: string, alpha: number, width: number) => {
    if (hole < 0.2) return stroke(from, to, color, alpha, width)
    stroke(from, Math.min(to, middle - hole), color, alpha, width)
    stroke(Math.max(from, middle + hole), to, color, alpha, width)
  }

  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  const strained = value.weave > 0.5
  const thick = options.weight * (options.strands === 3 ? 1.6 : 1.15)
  const dots = options.strands === 1 ? [thick * 0.5, thick * 2.6] : []
  ctx.setLineDash(dots)
  span(
    0,
    length,
    strained ? palette.solid.strain : palette.solid[options.base],
    0.5 + 0.45 * value.weave,
    thick,
  )
  if (lit > 0.5) span(0, lit, palette.solid[wire.tone], 0.5 + 0.5 * value.bright, thick * 1.25)
  ctx.setLineDash([])

  const traffic = value.flow * (1 - value.snap)
  if (traffic > 0.02) {
    const count = Math.max(1, Math.round(length / options.every))
    const moving = options.base === 'ink' ? palette.solid.accent : palette.solid[options.base]
    const color = strained ? palette.solid.strain : moving
    for (let j = 0; j < count; j++) {
      const p = ((wire.phase + j / count) % 1) * length
      const alpha = traffic * smooth(p / 14) * smooth((length - p) / 14)
      stroke(Math.max(0, p - 12), p, p <= lit ? palette.solid.ground : color, alpha, thick * 1.25)
    }
  }
  if (wire.head > 0.02 && options.glow > 0 && lit > 1) {
    spotAt(track, lit, spot)
    ctx.globalAlpha = wire.head
    ctx.fillStyle = palette.solid[wire.tone]
    ctx.beginPath()
    ctx.arc(spot.x, spot.y, 3.5, 0, Math.PI * 2)
    ctx.fill()
  }
}
