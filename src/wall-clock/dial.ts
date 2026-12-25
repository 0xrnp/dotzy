import { HEIGHT, write } from '../dot-display/font'

export type WallClockShape =
  'round' | 'square' | 'octagon' | 'oval' | 'arch' | 'flower' | 'sunburst' | 'cuckoo' | 'watch'

export type WallClockFace = 'numbers' | 'quarters' | 'roman' | 'marks' | 'dots'

/** Dots of one size, as a path of strokes without length: round ends make each of them a dot. */
export interface Dots {
  size: number
  path: string
}

export interface Hands {
  hour: readonly Dots[]
  minute: readonly Dots[]
  second: readonly Dots[]
}

/** Everything is drawn around 0, 0 in a clock that reaches 100 from there. */
export interface Dial {
  /** From the middle to the side and to the foot, with the room for the dots. */
  width: number
  height: number
  rim: readonly Dots[]
  face: readonly Dots[]
  /** How large everything on it is, next to a round clock. */
  scale: number
  hands: Hands
}

export type Spot = readonly [x: number, y: number]

/** Rounded, so that a server and a browser write the same. */
const round = (n: number) => Math.round(n * 100) / 100

export const dots = (size: number, spots: readonly Spot[]): Dots => ({
  size,
  path: spots.map(([x, y]) => `M${round(x)} ${round(y)}h0`).join(''),
})

/** Degrees go around as on a clock, from 0 at the top. */
const at = (degrees: number, radius: number): Spot => [
  radius * Math.sin((degrees * Math.PI) / 180),
  -radius * Math.cos((degrees * Math.PI) / 180),
]

/** From the middle to the side of a square, in this direction. */
const square = (degrees: number) => {
  const [x, y] = at(degrees, 1)
  return 1 / Math.max(Math.abs(x), Math.abs(y))
}

/** From the middle to the edge, in each direction. */
const EDGES: Record<WallClockShape, (degrees: number) => number> = {
  round: () => 100,
  square: (degrees) => 90 * square(degrees),
  octagon: (degrees) => {
    const [x, y] = at(((degrees + 22.5) % 45) - 22.5, 1)
    return 96 / Math.max(Math.abs(x), Math.abs(y))
  },
  oval: (degrees) => {
    const [x, y] = at(degrees, 1)
    return 1 / Math.hypot(x / 80, y / 100)
  },
  arch: (degrees) => (degrees <= 90 || degrees >= 270 ? 88 : 88 * square(degrees)),
  flower: (degrees) => 87 + 13 * Math.abs(Math.cos((degrees * 6 * Math.PI) / 180)),
  sunburst: () => 69,
  cuckoo: () => 74,
  watch: () => 82,
}

const GAP = 5
const STEPS = 1440

/** The edge walked in even steps, as degrees, so that its dots are as far apart everywhere. */
function around(edge: (degrees: number) => number): number[] {
  const walked = [0]
  let [x, y] = at(0, edge(0))
  for (let i = 1; i <= STEPS; i++) {
    const degrees = ((i % STEPS) * 360) / STEPS
    const [nextX, nextY] = at(degrees, edge(degrees))
    walked.push((walked[i - 1] ?? 0) + Math.hypot(nextX - x, nextY - y))
    x = nextX
    y = nextY
  }
  const length = walked[STEPS] ?? 0
  // By fours, so that all quarters look the same.
  const count = Math.round(length / GAP / 4) * 4
  let i = 0
  return Array.from({ length: count }, (_, n) => {
    const goal = (n * length) / count
    while ((walked[i + 1] ?? length) < goal) i++
    const [from, to] = [walked[i] ?? 0, walked[i + 1] ?? length]
    return ((i + (goal - from) / (to - from || 1)) * 360) / STEPS
  })
}

/** Rays of dots that get smaller on their way out, a long one at every hour. */
function rays(): Dots[] {
  const rows = Array.from({ length: 24 }, (_, n) => ({
    degrees: n * 15,
    count: n % 2 === 0 ? 7 : 4,
  }))
  return Array.from({ length: 7 }, (_, i) =>
    dots(
      4 - i * 0.4,
      rows.filter(({ count }) => i < count).map(({ degrees }) => at(degrees, 76 + i * 4)),
    ),
  )
}

const ROMAN = ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI']

/** A word made of dots `pitch` apart, around a spot. */
function word(text: string, [x, y]: Spot, pitch: number): Spot[] {
  const { columns, lit } = write(text)
  const spots: Spot[] = []
  for (const [i, on] of lit.entries())
    if (on)
      spots.push([
        x + ((i % columns) - (columns - 1) / 2) * pitch,
        y + (Math.floor(i / columns) - (HEIGHT - 1) / 2) * pitch,
      ])
  return spots
}

export function dialOf(shape: WallClockShape, face: WallClockFace): Dial {
  const edge = EDGES[shape]
  const steps = around(edge)
  const least = Math.min(...steps.map(edge))
  /** So far inside the edge, and alongside it everywhere: straight sides stay straight. */
  const within = (degrees: number, far: number) => at(degrees, edge(degrees) * (1 - far / least))
  const scale = (least - 14) / 86
  const hours = Array.from({ length: 12 }, (_, hour) => ({ hour, degrees: hour * 30 }))
  const isQuarter = ({ hour }: { hour: number }) => hour % 3 === 0
  const inside = (degrees: number, far: number) => within(degrees, 14 + far * scale)
  const minutes = Array.from({ length: 60 }, (_, minute) => minute)
    .filter((minute) => minute % 5 !== 0)
    .map((minute) => inside(minute * 6, 0))
  const words = (pitch: number, far: number, list: readonly (readonly [string, number])[]) =>
    dots(
      pitch * 0.86 * scale,
      list.flatMap(([text, degrees]) => word(text, inside(degrees, far), pitch * scale)),
    )
  const row = (size: number, count: number, which: typeof hours) =>
    dots(
      size * scale,
      which.flatMap(({ degrees }) =>
        Array.from({ length: count }, (_, i) => inside(degrees, i * 4.6)),
      ),
    )
  const small = dots(1.5 * scale, minutes)
  const faces: Record<WallClockFace, () => Dots[]> = {
    numbers: () => [
      small,
      row(3, 1, hours),
      words(
        2.5,
        16,
        hours.map(({ hour, degrees }) => [String(hour || 12), degrees]),
      ),
    ],
    quarters: () => [
      small,
      row(
        3,
        3,
        hours.filter((hour) => !isQuarter(hour)),
      ),
      row(3, 1, hours.filter(isQuarter)),
      words(
        3.2,
        19,
        hours.filter(isQuarter).map(({ hour, degrees }) => [String(hour || 12), degrees]),
      ),
    ],
    roman: () => [
      small,
      row(3, 1, hours),
      words(
        2,
        20,
        hours.map(({ hour, degrees }) => [ROMAN[hour] ?? '', degrees]),
      ),
    ],
    marks: () => [
      small,
      row(
        3.2,
        3,
        hours.filter((hour) => !isQuarter(hour)),
      ),
      row(4.4, 4, hours.filter(isQuarter)),
    ],
    dots: () => [
      row(
        5,
        1,
        hours.filter((hour) => !isQuarter(hour)),
      ),
      row(8, 1, hours.filter(isQuarter)),
    ],
  }
  const rim = [
    dots(
      3.8,
      steps.map((degrees) => at(degrees, edge(degrees))),
    ),
    dots(
      2.4,
      steps.map((degrees) => within(degrees, 5)),
    ),
  ]
  const isSun = shape === 'sunburst'
  const reach = (side: 0 | 1) =>
    isSun ? 100 : Math.max(...steps.map((degrees) => Math.abs(at(degrees, edge(degrees))[side])))
  return {
    width: round(reach(0) + 3),
    height: round(reach(1) + 3),
    rim: isSun ? [...rim, ...rays()] : rim,
    face: faces[face](),
    scale: round(scale),
    hands: face === 'marks' || face === 'dots' ? LONG : face === 'roman' ? SHORTER : SHORT,
  }
}

/** A row of dots from the middle up, and the same `beside` it when a hand is two dots wide. */
function hand(size: number, gap: number, from: number, to: number, beside: number): Dots {
  const count = Math.round((to - from) / gap)
  const spots: Spot[] = []
  for (let i = 0; i <= count; i++) {
    const y = -(from + ((to - from) * i) / count)
    // Its tip is one dot.
    if (beside === 0 || i === count) spots.push([0, y])
    else spots.push([-beside, y], [beside, y])
  }
  return dots(size, spots)
}

const handsOf = (hour: number, minute: number, second: number): Hands => ({
  hour: [hand(4, 4.2, 6, hour, 2.1)],
  minute: [hand(3.2, 3.6, 6, minute, 1.7)],
  second: [hand(1.9, 3.2, 6, second, 0), hand(3.2, 4, -18, -10, 0)],
})
const LONG = handsOf(46, 72, 76)
/** They end before the numbers. Dots over dots could not be read. */
const SHORT = handsOf(38, 56, 58)
const SHORTER = handsOf(34, 48, 50)

/** What hangs under the clock: a rod, and a round weight. */
export function pendulumOf(height: number): { dots: Dots[]; foot: number } {
  const middle = height + 58
  const weight: Spot[] = [[0, middle]]
  for (const [ring, count] of [
    [5, 6],
    [10, 12],
    [15, 18],
  ] as const)
    for (let i = 0; i < count; i++) {
      const [x, y] = at((i * 360) / count, ring)
      weight.push([x, y + middle])
    }
  const rod: Spot[] = []
  for (let y = height + 4; y < middle - 19; y += 4) rod.push([0, y])
  return { dots: [dots(2.4, rod), dots(4, weight)], foot: middle + 18 }
}
