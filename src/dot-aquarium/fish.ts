import { smooth } from '../engine/painters/shared'

export type DotAquariumKind = 'small' | 'gold' | 'angel' | 'puffer' | 'eel' | 'jelly'

/**
 * What a fish looks like and how it swims. Lengths are shares of the length of its body, and places
 * go from 0 at the nose to 1 where the tail begins.
 */
export interface Kind {
  /** How long it is beside the others. */
  long: number
  /** Half of its height at each place. */
  body: (at: number) => number
  tail: { long: number; high: number; fork: number }
  /** Fins above and below: where they begin and end, how high they are, and how far they lean back. */
  fins: readonly { from: number; to: number; high: number; lean: number; below?: boolean }[]
  /** True where it has its second colour. */
  marked: (at: number, across: number) => boolean
  /** Pixels a second, beats a second, and how much of its body goes with a beat. */
  speed: number
  beat: number
  bend: number
}

const round =
  (high: number, front = 0.72) =>
  (at: number) =>
    high * Math.sin(Math.PI * Math.min(1, Math.max(0, at * 0.97 + 0.03)) ** front) ** 0.85

export const KINDS: Readonly<Record<DotAquariumKind, Kind>> = {
  small: {
    long: 0.72,
    body: round(0.17),
    tail: { long: 0.3, high: 0.19, fork: 0.62 },
    fins: [{ from: 0.36, to: 0.62, high: 0.1, lean: 0.16 }],
    marked: (_, across) => Math.abs(across - 0.01) < 0.045,
    speed: 46,
    beat: 2.5,
    bend: 0.05,
  },
  gold: {
    long: 1.02,
    body: round(0.26, 0.66),
    tail: { long: 0.56, high: 0.36, fork: 0.42 },
    fins: [
      { from: 0.24, to: 0.72, high: 0.18, lean: 0.24 },
      { from: 0.56, to: 0.78, high: 0.16, lean: 0.24, below: true },
    ],
    marked: (at, across) => across > 0.1 && at < 0.74,
    speed: 27,
    beat: 1.2,
    bend: 0.07,
  },
  angel: {
    long: 0.95,
    body: round(0.4, 0.74),
    tail: { long: 0.3, high: 0.22, fork: 0.1 },
    fins: [
      { from: 0.3, to: 0.76, high: 0.52, lean: 0.62 },
      { from: 0.34, to: 0.78, high: 0.52, lean: 0.62, below: true },
    ],
    marked: (at) => (at > 0.24 && at < 0.34) || (at > 0.56 && at < 0.68),
    speed: 20,
    beat: 0.9,
    bend: 0.035,
  },
  puffer: {
    long: 0.9,
    body: round(0.38, 0.6),
    tail: { long: 0.24, high: 0.15, fork: 0 },
    fins: [
      { from: 0.66, to: 0.84, high: 0.13, lean: 0.1 },
      { from: 0.68, to: 0.84, high: 0.11, lean: 0.1, below: true },
    ],
    marked: (at, across) => across > 0.14 && at < 0.8,
    speed: 17,
    beat: 1.7,
    bend: 0.03,
  },
  eel: {
    long: 2.5,
    body: (at) => 0.052 * smooth(at * 9 + 0.35) * (1 - 0.55 * at),
    tail: { long: 0.06, high: 0.02, fork: 0 },
    fins: [{ from: 0.18, to: 0.96, high: 0.028, lean: 0.01 }],
    marked: (at) => Math.sin(at * 52) > 0.45,
    speed: 25,
    beat: 0.95,
    bend: 0.09,
  },
  jelly: {
    long: 0.85,
    body: () => 0,
    tail: { long: 0, high: 0, fork: 0 },
    fins: [],
    marked: () => false,
    speed: 9,
    beat: 0.42,
    bend: 0,
  },
}

export const kindOf = (kind: DotAquariumKind | undefined): DotAquariumKind =>
  kind !== undefined && Object.hasOwn(KINDS, kind) ? kind : 'small'

export const BODY = 0
export const MARK = 1
export const EYE = 2

/** The dots of a fish: along, across, size, and which part it is. Four numbers each. */
export function dotsOf(name: DotAquariumKind, pixels: number): Float32Array {
  const { body, tail, fins, marked } = KINDS[name]
  const dots: number[] = []
  // Small ones have fewer dots, and not smaller ones.
  const gap = Math.max(2.9, Math.min(4.4, 2.2 + pixels * 0.026)) / pixels
  const add = (at: number, across: number, size: number, part: number) =>
    dots.push(at, across, size * gap * 0.5, part)
  const lift = gap * 0.88
  for (let row = -40; row <= 40; row++) {
    const across = row * lift
    const from = row % 2 ? gap / 2 : 0
    for (let at = from; at <= 1; at += gap) {
      const half = body(at)
      const share = Math.abs(across) / (half || 1)
      if (share > 1) continue
      add(at, across, 1 - 0.42 * share ** 2, marked(at, across) ? MARK : BODY)
    }
    for (let at = 0.96 + from; at < 1 + tail.long; at += gap) {
      const out = (at - 0.96) / (tail.long + 0.04)
      const high = 0.03 + (tail.high - 0.03) * out ** 0.8
      const share = Math.abs(across) / high
      // The middle of a forked tail is open.
      if (share > 1 || share < tail.fork * (out * 2 - 1)) continue
      add(at, across, 0.78 - 0.2 * out, BODY)
    }
  }
  for (const { from, to, high, lean, below } of fins) {
    for (let up = lift * 0.6; up <= high; up += lift) {
      const share = up / high
      for (let at = from; at <= to; at += gap) {
        // It becomes narrower to its tip, and that is behind its foot.
        const along = (at - from) / (to - from)
        if (along < share * 0.55 || along > 1 - share * 0.2) continue
        const foot = body(at)
        add(at + lean * share, (foot + up) * (below ? 1 : -1), 0.72 - 0.26 * share, BODY)
      }
    }
  }
  if (name !== 'jelly') add(name === 'eel' ? 0.035 : 0.17, -body(0.17) * 0.24, 1.25, EYE)
  return Float32Array.from(dots)
}
