import { type Dots, dots, type Spot, type WallClockShape } from './dial'

/** What is around a dial that is not a whole clock by itself. */
export interface Case {
  /** From the middle of the dial to the side, up and down, with the room for the dots. */
  width: number
  top: number
  foot: number
  /** The body, and what is brighter on it. */
  body: readonly Dots[]
  trim: readonly Dots[]
  /** What hangs beside a pendulum, and how far down. */
  weights: { dots: readonly Dots[]; foot: number } | null
}

/** Dots from one place to another, about `gap` apart. */
function line([fromX, fromY]: Spot, [toX, toY]: Spot, gap: number): Spot[] {
  const count = Math.max(1, Math.round(Math.hypot(toX - fromX, toY - fromY) / gap))
  return Array.from(
    { length: count + 1 },
    (_, i): Spot => [fromX + ((toX - fromX) * i) / count, fromY + ((toY - fromY) * i) / count],
  )
}
/** The same on the left as on the right. What is in the middle is there once. */
const both = (spots: readonly Spot[]): Spot[] =>
  spots.flatMap(([x, y]): Spot[] =>
    Math.abs(x) < 0.01
      ? [[x, y]]
      : [
          [x, y],
          [-x, y],
        ],
  )

/** The little door in the gable: the middle of its foot, half of its width, and where its arch begins. */
const DOOR = { y: -88, half: 17, arch: -107 }
const inDoor = (x: number, y: number, more = 0) =>
  y <= DOOR.y + more &&
  Math.abs(x) <= DOOR.half + more &&
  (y >= DOOR.arch || Math.hypot(x, y - DOOR.arch) <= DOOR.half + more)

/** The roof goes from its top down to here on both sides. */
const RIDGE: Spot = [0, -157]
const EAVES: Spot = [118, -70]
const roofAt = (x: number) => RIDGE[1] + ((EAVES[1] - RIDGE[1]) * Math.abs(x)) / EAVES[0]

function house(): Case {
  const roof = (down: number, short: number, gap: number) =>
    both(line([0, RIDGE[1] + down], [EAVES[0] - short, roofAt(EAVES[0] - short) + down], gap))
  const wall = 93
  const base = 95
  // Carved wood hangs from the roof, a long piece and a short one in turn.
  const carved: Spot[] = both(
    Array.from({ length: 13 }, (_, i) => 8 + i * 8.2).flatMap((x, i): Spot[] =>
      Array.from({ length: i % 2 ? 1 : 2 }, (_, k): Spot => [x, roofAt(x) + 20 + k * 4.6]),
    ),
  )
  const boards: Spot[] = []
  for (let y = -132; y < base - 6; y += 8)
    for (let x = 4; x < wall - 6; x += 8) {
      const [px, py] = [x + (Math.round(y / 8) % 2 ? 4 : 0), y]
      if (px > wall - 6 || py < roofAt(px) + 29) continue
      if (Math.hypot(px, py) < 85 || inDoor(px, py, 9) || (px > 32 && py > 40)) continue
      boards.push([px, py])
    }
  // Two leaves in each corner below the dial, one up and one towards the middle.
  const leaf = ([x, y]: Spot, [toX, toY]: Spot): Spot[] => {
    const long = Math.hypot(toX, toY)
    return line([0, 0], [1, 0], 4 / long).flatMap(([t]): Spot[] => {
      const half = 6.6 * Math.sin(Math.PI * t ** 0.8)
      const middle: Spot = [x + toX * t, y + toY * t]
      if (half < 2.4) return [middle]
      const [outX, outY] = [(-toY / long) * half, (toX / long) * half]
      return [
        [middle[0] + outX, middle[1] + outY],
        [middle[0] - outX, middle[1] - outY],
      ]
    })
  }
  const leaves = [...leaf([81, 83], [-1, -37]), ...leaf([77, 85], [-40, 0])]
  const door: Spot[] = [
    ...both(line([DOOR.half + 4, DOOR.y], [DOOR.half + 4, DOOR.arch], 4)),
    ...Array.from({ length: 17 }, (_, i): Spot => {
      const angle = (i / 16) * Math.PI
      return [Math.cos(angle) * (DOOR.half + 4), DOOR.arch - Math.sin(angle) * (DOOR.half + 4)]
    }),
  ]
  const chain = (x: number, to: number) => line([x, base + 13], [x, to], 4.4)
  const cone = (x: number, top: number): Spot[] =>
    [1, 2, 3, 4, 4, 3, 3, 2, 1].flatMap((count, row) =>
      Array.from(
        { length: count },
        (_, i): Spot => [x + (i - (count - 1) / 2) * 4.6, top + row * 4],
      ),
    )
  return {
    width: EAVES[0] + 5,
    top: -RIDGE[1] + 5,
    foot: base + 11,
    body: [
      dots(1.6, both(boards)),
      dots(3, both(line([wall, roofAt(wall) + 16], [wall, base - 6], 4.6))),
      dots(2, both(line([wall - 5, roofAt(wall) + 18], [wall - 5, base - 7], 4.6))),
      dots(3.4, both(line([0, base], [wall + 10, base], 4.8))),
      dots(2.8, both(line([2.4, base + 5], [wall + 3, base + 5], 4.8))),
      dots(3, roof(12.5, 3, 4.6)),
    ],
    trim: [
      dots(4.6, roof(0, 0, 4.9)),
      dots(3.8, roof(6.4, 1.5, 4.8)),
      dots(2.4, carved),
      dots(3, door),
      dots(2.8, both(line([1.9, DOOR.y + 4], [DOOR.half + 9, DOOR.y + 4], 3.8))),
      dots(2.7, both(leaves)),
    ],
    weights: {
      dots: [
        dots(2, [...chain(-64, base + 36), ...chain(64, base + 58)]),
        dots(4, [...cone(-64, base + 42), ...cone(64, base + 64)]),
      ],
      foot: base + 100,
    },
  }
}

/** Half of a strap at this height. It becomes a little narrower on its way. */
const strapAt = (y: number) => 41 - Math.max(0, Math.abs(y) - 84) * 0.13

function watch(): Case {
  const end = 156
  const leather: Spot[] = []
  const edge: Spot[] = []
  const pitch = 5.4
  for (let row = 0; ; row++) {
    const y = 88 + row * pitch * 0.87
    if (y > end) break
    // The lower end is round, and the upper one goes around the buckle.
    const tip = Math.max(0, y - (end - 24)) / 24
    const lower = strapAt(y) * Math.sqrt(1 - Math.min(1, tip) ** 2 * 0.86)
    for (const [side, half] of [
      [1, lower],
      [-1, strapAt(y)],
    ] as const) {
      if (side < 0 && y > end - 17) continue
      edge.push([half, side * y], [-half, side * y])
      for (let x = row % 2 ? pitch / 2 : 0; x < half - 5; x += pitch) {
        const hole = side > 0 && [108, 124, 140].some((at) => Math.hypot(x, y - at) < 6)
        if (!hole) leather.push(...both([[x, side * y]]))
      }
    }
  }
  const [wide, near, far] = [strapAt(end) + 7, -(end - 17), -(end + 4)]
  const buckle: Spot[] = [
    ...both(line([0, far], [wide, far], 4.6)),
    ...both(line([wide, far + 4.6], [wide, near + 5], 4.6)),
  ]
  const lugs: Spot[] = both(
    [-1, 1].flatMap((side) => [
      ...line([46, side * 78], [46, side * 95], 4.4),
      ...line([50.6, side * 75], [50.6, side * 91], 4.4),
    ]),
  )
  const crown: Spot[] = [-8, -4, 0, 4, 8].flatMap((y): Spot[] => [
    [88.5, y],
    [92.5, y],
  ])
  return {
    width: 97,
    top: end + 8,
    foot: end + 4,
    body: [dots(3.1, leather), dots(2.4, edge)],
    trim: [
      dots(3.8, buckle),
      dots(3, line([0, far + 5], [0, near + 1], 4)),
      dots(4, lugs),
      dots(3.4, crown),
    ],
    weights: null,
  }
}

export const caseOf = (shape: WallClockShape): Case | null =>
  shape === 'cuckoo' ? house() : shape === 'watch' ? watch() : null

const BIRD = [
  '.......####...',
  '......######..',
  '......##.###..',
  '......######ov',
  '#......####...',
  '##.....#####..',
  '.##...#######.',
  '..##.########.',
  '...##########.',
  '....#########.',
  '......######..',
  '.......o..o...',
]

/** The bird on its board, and the two halves of its door. Each half turns on its outer side. */
export function cuckoo() {
  const pitch = 2.8
  const parts = (sign: string): Spot[] =>
    BIRD.flatMap((row, y) =>
      [...row].flatMap((one, x): Spot[] =>
        one === sign ? [[(x - 7) * pitch, DOOR.y - 1 - (BIRD.length - 1 - y) * pitch]] : [],
      ),
    )
  const door: Spot[] = []
  for (let y = DOOR.y - 1.6; y > DOOR.arch - DOOR.half; y -= 3.7)
    for (let x = 1.9; x < DOOR.half; x += 3.7) if (inDoor(x, y)) door.push([x, y])
  const board: Spot[] = both(line([0, DOOR.y + 1], [13, DOOR.y + 1], 3.4))
  const bird = parts('#')
  return {
    /** Room around the bird, or the frame of its door would shine through it. */
    room: [dots(9, [...bird, ...parts('o'), ...parts('v')])],
    bird: [dots(2.9, bird)],
    // Smaller at its end, so that it is a point.
    beak: [dots(2.5, parts('o')), dots(1.5, parts('v')), dots(2.8, board)],
    right: [dots(2.9, door)],
    left: [
      dots(
        2.9,
        door.map(([x, y]): Spot => [-x, y]),
      ),
    ],
    /** Where a half is fixed to the house. */
    hinge: DOOR.half + 1,
    /** Between its feet, around which it nods. */
    feet: DOOR.y,
  }
}
