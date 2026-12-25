/** A picture to start from, as data: a line for each row, with `O` for a live cell. */
export interface LifePattern {
  name: string
  rows: readonly string[]
}

export const lifePatterns: readonly LifePattern[] = [
  { name: 'R-pentomino', rows: ['.OO', 'OO.', '.O.'] },
  { name: 'Glider', rows: ['.O.', '..O', 'OOO'] },
  { name: 'Blinker', rows: ['OOO'] },
  { name: 'Spaceship', rows: ['.O..O', 'O....', 'O...O', 'OOOO.'] },
  { name: 'Acorn', rows: ['.O.....', '...O...', 'OO..OOO'] },
  { name: 'Pentadecathlon', rows: ['..O....O..', 'OO.OOOO.OO', '..O....O..'] },
  {
    name: 'Pulsar',
    rows: [
      '..OOO...OOO..',
      '.............',
      'O....O.O....O',
      'O....O.O....O',
      'O....O.O....O',
      '..OOO...OOO..',
      '.............',
      '..OOO...OOO..',
      'O....O.O....O',
      'O....O.O....O',
      'O....O.O....O',
      '.............',
      '..OOO...OOO..',
    ],
  },
  {
    name: 'Glider gun',
    rows: [
      '........................O...........',
      '......................O.O...........',
      '............OO......OO............OO',
      '...........O...O....OO............OO',
      'OO........O.....O...OO..............',
      'OO........O...O.OO....O.O...........',
      '..........O.....O.......O...........',
      '...........O...O....................',
      '............OO......................',
    ],
  },
]

const LIVE = /[O#*]/

const linesOf = (pattern: LifePattern): readonly string[] =>
  Array.isArray(pattern?.rows) ? pattern.rows.filter((line) => typeof line === 'string') : []

/** Whether all of a pattern is on a board of this size. */
export function fits(pattern: LifePattern, columns: number, rows: number): boolean {
  const lines = linesOf(pattern)
  return lines.length > 0 && lines.length <= rows && lines.every((line) => line.length <= columns)
}

/** A board with the pattern in its middle. What does not fit is left out. */
export function place(pattern: LifePattern | undefined, columns: number, rows: number): Uint8Array {
  const cells = new Uint8Array(columns * rows)
  if (!pattern) return cells
  const lines = linesOf(pattern)
  let wide = 0
  for (const line of lines) wide = Math.max(wide, line.length)
  const left = Math.floor((columns - wide) / 2)
  const top = Math.floor((rows - lines.length) / 2)
  lines.forEach((line, y) => {
    for (let x = 0; x < line.length; x++) {
      const column = left + x
      const row = top + y
      const inside = column >= 0 && row >= 0 && column < columns && row < rows
      if (inside && LIVE.test(line.charAt(x))) cells[row * columns + column] = 1
    }
  })
  return cells
}

/**
 * The next generation, by Conway's rules: a live cell with 2 or 3 live neighbours stays, and an
 * empty one with 3 comes alive. With `wrap`, each edge is a neighbour of the one across.
 */
export function nextGeneration(
  cells: Uint8Array,
  columns: number,
  rows: number,
  wrap: boolean,
): Uint8Array {
  const next = new Uint8Array(cells.length)
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      let near = 0
      for (let down = -1; down <= 1; down++) {
        for (let across = -1; across <= 1; across++) {
          if (across === 0 && down === 0) continue
          let x = column + across
          let y = row + down
          if (wrap) {
            x = (x + columns) % columns
            y = (y + rows) % rows
          } else if (x < 0 || y < 0 || x >= columns || y >= rows) continue
          near += cells[y * columns + x] ?? 0
        }
      }
      const at = row * columns + column
      next[at] = near === 3 || (near === 2 && cells[at] === 1) ? 1 : 0
    }
  }
  return next
}
