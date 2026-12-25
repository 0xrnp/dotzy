import { type Spot, spotAt } from '../geometry'
import { clamp, droop, noise, type Painter, smooth } from './shared'

const spot: Spot = { x: 0, y: 0, nx: 0, ny: 0 }

/** The marks that run along a wire, without the wire. */
export const traffic: Painter = (ctx, wire, palette) => {
  const { track, value, options } = wire
  if (!track?.length) return
  const { length } = track
  const strength = value.flow * (1 - value.snap)
  if (strength <= 0.02) return
  const count = Math.max(1, Math.round(length / options.every))
  ctx.fillStyle = palette.solid(value.weave > 0.5 ? 'strain' : wire.light)
  for (let j = 0; j < count; j++) {
    const p = ((wire.phase + j / count) % 1) * length
    const alpha = strength * smooth(p / 18) * smooth((length - p) / 18)
    for (let tail = 0; tail < 6 && p >= tail * 3.2; tail++) {
      spotAt(track, p - tail * 3.2, spot)
      const size = (2.6 - tail * 0.3) * (options.weight > 1.6 ? 1.3 : 1.1)
      ctx.globalAlpha = alpha * (1 - tail / 6)
      ctx.fillRect(spot.x - size / 2, spot.y - size / 2, size, size)
    }
  }
}

/** Strands made of small square dots. */
export const stipple: Painter = (ctx, wire, palette) => {
  const { track, value, options } = wire
  if (!track?.length) return
  const { length } = track
  const { strands, weight } = options
  const middle = length * options.breakAt
  const lit = value.lit * length
  const ramp = palette.ramp(wire.light)
  const quiet = palette.solid(wire.rest)
  const drop = droop(wire)
  const hole = value.snap * options.gap
  const pace = weight > 1.6 ? 3.7 : 3.1
  // A plain wire ends in a dot, exactly at its edge. One that fades out has no edge to meet.
  const step = options.taper ? pace : length / Math.max(1, Math.round(length / pace))
  const spread = weight / 1.25
  const side = (strand: number) => strand - (strands - 1) / 2
  const fade = (p: number) =>
    options.taper
      ? smooth(p / Math.min(46, length * 0.2)) * smooth((length - p) / Math.min(36, length * 0.18))
      : 1

  for (let strand = 0; strand < strands; strand++) {
    for (let i = 0, p = 0; p <= length + 0.01; i++, p = i * step) {
      if (value.snap > 0.02 && Math.abs(p - middle) < hole) continue
      const edge = fade(p)
      const grain = noise(i * 3.7 + strand * 91)
      spotAt(track, p, spot)
      let offset = side(strand) * spread * (1.9 + options.swell * Math.sin((Math.PI * p) / length))
      let drooped = 0
      let alpha = 0.18 + 0.38 * edge
      let color = quiet
      let size = weight
      if (lit > 0 && p <= lit) {
        alpha += (0.2 + 0.75 * edge - alpha) * value.bright
        const behind = wire.head > 0.05 ? Math.floor((lit - p) / 7) : 9
        color = ramp[Math.min(9, behind)] ?? quiet
        size *= 1 + 0.28 * value.bright
      }
      if (value.weave > 0.02) {
        offset += 3 * value.weave * Math.sin(p / 14 - wire.clock * 2.6 + strand * 2.1)
        alpha += (0.35 + 0.65 * edge - alpha) * value.weave
        color = palette.solid('strain')
      }
      if (value.snap > 0.02) {
        const near = p < middle
        const reach = clamp(near ? p / middle : (length - p) / (length - middle)) ** 2.4
        drooped = drop * reach * (near ? 1 : 0.8)
        offset += (side(strand) || 0.5) * reach * reach * 4.5 * value.snap
      }
      ctx.fillStyle = color
      ctx.globalAlpha = alpha * (0.72 + 0.28 * grain)
      ctx.fillRect(
        spot.x + spot.nx * offset - size / 2,
        spot.y + spot.ny * offset + drooped - size / 2 + (grain - 0.5) * 0.7,
        size,
        size,
      )
    }
  }

  traffic(ctx, wire, palette)

  if (wire.head > 0.02 && options.glow > 0 && lit > 1) {
    spotAt(track, lit, spot)
    const light = palette.glow(wire.light)
    ctx.globalAlpha = 0.42 * wire.head
    const r = options.glow
    if (light) ctx.drawImage(light, spot.x - r, spot.y - r, r * 2, r * 2)
    const tail = Math.min(56, length * 0.4)
    for (let j = 0; j < 56; j++) {
      const back = (j / 56) ** 1.6 * tail
      if (back > lit) break
      spotAt(track, lit - back, spot)
      const offset =
        (noise(j * 7.3) - 0.5) * 6.6 * (1 - back / 90) * Math.sqrt(clamp((back + 2.5) / 9))
      const size = 2.1 - back / 70
      ctx.fillStyle = ramp[Math.min(9, Math.floor(back / 7))] ?? quiet
      ctx.globalAlpha = wire.head * (1 - back / 90)
      ctx.fillRect(
        spot.x + spot.nx * offset - size / 2,
        spot.y + spot.ny * offset - size / 2,
        size,
        size,
      )
    }
  }

  if (wire.target.snap > 0 && options.sparks > 0 && wire.age < 0.9) {
    spotAt(track, middle, spot)
    const { age } = wire
    ctx.fillStyle = ramp[Math.min(9, Math.floor(age * 14))] ?? quiet
    for (let j = 0; j < 24; j++) {
      const life = 1 - age / (0.45 + 0.4 * noise(j))
      if (life <= 0) continue
      const angle = noise(j * 3.1) * Math.PI * 2
      const speed = (26 + 90 * noise(j * 5.7)) * options.sparks
      ctx.globalAlpha = life
      ctx.fillRect(
        spot.x + Math.cos(angle) * speed * age - 1,
        spot.y + Math.sin(angle) * speed * age * 0.7 + 120 * options.sparks * age * age - 1,
        2,
        2,
      )
    }
  }
}
