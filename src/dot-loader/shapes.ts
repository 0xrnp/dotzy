export type DotLoaderShape = 'wave' | 'orbit' | 'grid' | 'snake' | 'pulse'

export interface LoaderDot {
  x: number
  y: number
  /** When it lights up, as a share of a turn. */
  at: number
  /** Lights up twice in a turn. */
  twice?: boolean
}

export interface LoaderDrawing {
  width: number
  height: number
  dots: readonly LoaderDot[]
}

/** Dots at whole places on a grid, each in the middle of its cell. */
function onGrid(
  width: number,
  height: number,
  atOf: (x: number, y: number) => Omit<LoaderDot, 'x' | 'y'> | null,
): LoaderDrawing {
  const dots = Array.from({ length: width * height }, (_, i): LoaderDot | null => {
    const [x, y] = [i % width, Math.floor(i / width)]
    const at = atOf(x, y)
    return at && { x: x + 0.5, y: y + 0.5, ...at }
  })
  return { width, height, dots: dots.filter((dot) => dot !== null) }
}

/** Through every place of four rows of four, and back to the start. */
const PATH = [0, 1, 2, 3, 7, 6, 5, 9, 10, 11, 15, 14, 13, 12, 8, 4]

export const SHAPES: Readonly<Record<DotLoaderShape, LoaderDrawing>> = {
  // A swell that runs to the right: up, middle, down, middle, a quarter of a turn from column to
  // column.
  wave: onGrid(5, 3, (x, y) =>
    y === 1 ? { at: ((x / 4) % 0.5) * 2, twice: true } : { at: (x / 4 + y / 4 + 0.25) % 1 },
  ),
  orbit: {
    width: 5,
    height: 5,
    dots: Array.from({ length: 8 }, (_, i) => {
      const angle = (i / 8) * 2 * Math.PI
      const place = (n: number) => Math.round((2.5 + 2 * n) * 1000) / 1000
      return { x: place(Math.sin(angle)), y: place(-Math.cos(angle)), at: i / 8 }
    }),
  },
  grid: onGrid(3, 3, (x, y) => ({ at: (x + y) * 0.12 })),
  snake: onGrid(4, 4, (x, y) => ({ at: PATH.indexOf(y * 4 + x) / PATH.length })),
  pulse: onGrid(5, 5, (x, y) => {
    const far = Math.hypot(x - 2, y - 2)
    return far > 2.5 ? null : { at: far * 0.17 }
  }),
}
