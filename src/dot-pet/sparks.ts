import { type Cells, NOTHING, parse } from './picture'

export type SparkName = 'heart' | 'z' | 'drop' | 'spark' | 'dirt' | 'crumbs' | 'note'

interface Drawing {
  cells: Cells
  /** In the colour of the coat instead of the accent. */
  plain?: boolean
  seconds: number
  /** Where it is after a share of its time, from where it left. */
  path: (share: number, turn: number) => readonly [x: number, y: number]
  /** So many leave at once. */
  count?: number
}

const up = (high: number) => (t: number) => -high * (1 - (1 - t) ** 2)

const DRAWINGS: Readonly<Record<SparkName, Drawing>> = {
  heart: {
    cells: parse(`
##.##
#####
.###.
..#..`),
    seconds: 1.5,
    path: (t) => [Math.sin(t * 7) * 0.9, up(8)(t) - 3],
  },
  z: {
    cells: parse(`
####
..#.
.#..
####`),
    plain: true,
    seconds: 2.6,
    path: (t) => [Math.sin(t * 5) * 1.5 + t * 3, -9 * t - 2],
  },
  drop: {
    cells: parse(`
#
#`),
    seconds: 0.9,
    path: (t) => [0, 7 * t * t],
  },
  spark: {
    cells: parse('#'),
    seconds: 0.75,
    count: 9,
    path: (t, turn) => {
      const angle = Math.PI * (1.05 + turn * 0.9)
      const far = 12 * (1 - (1 - t) ** 2)
      return [Math.cos(angle) * far, Math.sin(angle) * far * 0.8 + 3 * t * t]
    },
  },
  dirt: {
    cells: parse('#'),
    plain: true,
    seconds: 0.6,
    count: 5,
    path: (t, turn) => [-(2 + turn * 8) * t, -(26 + ((turn * 4) % 3) * 6) * t * (1 - t)],
  },
  crumbs: {
    cells: parse('#'),
    plain: true,
    seconds: 0.4,
    count: 3,
    path: (t, turn) => [(turn * 8 - 2) * t, -(12 + turn * 6) * t * (1 - t)],
  },
  note: {
    cells: parse(`
.##
.#.
##.
##.`),
    seconds: 1.5,
    path: (t) => [Math.sin(t * 6) * 1.2 + t * 2, up(8)(t) - 3],
  },
}

export interface Spark {
  drawing: Drawing
  column: number
  row: number
  /** -1 when the animal stands the other way round. */
  side: number
  /** From 0 to 1, where it is among those that left with it. */
  turn: number
  age: number
}

export const sparksOf = (
  name: SparkName,
  column: number,
  row: number,
  flipped: boolean,
): Spark[] => {
  const drawing = DRAWINGS[name]
  const count = drawing.count ?? 1
  return Array.from({ length: count }, (_, i) => ({
    drawing,
    column,
    row,
    side: flipped ? -1 : 1,
    turn: count > 1 ? i / (count - 1) : 0,
    age: 0,
  }))
}

/** Calls `dot` for each dot of it. It fades in the last part of its time. */
export function drawSpark(
  { drawing, column, row, side, turn, age }: Spark,
  dot: (x: number, y: number, strength: number, plain: boolean) => void,
): void {
  const { cells, seconds, path, plain = false } = drawing
  const share = Math.min(1, age / seconds)
  const [x, y] = path(share, turn)
  const strength = share < 0.6 ? 1 : 1 - (share - 0.6) / 0.4
  cells.cells.forEach((code, i) => {
    if (code === NOTHING) return
    const across = i % cells.columns
    // The place is that of its middle.
    const middle = cells.columns >> 1
    dot(
      Math.round(column + x * side) + across - middle,
      Math.round(row + y) + (i - across) / cells.columns,
      strength,
      plain,
    )
  })
}
