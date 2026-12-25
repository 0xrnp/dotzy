import { smallest } from '../engine/geometry'

/**
 * What a sign in a picture draws:
 *
 * - `.` nothing, and what is behind it can be seen
 * - `#` a dot of the coat
 * - `+` a small dot, for shade
 * - `o` a dot in the accent colour, such as a nose
 * - `@` an eye. Signs that touch are one eye, and it looks around and blinks by itself.
 * - `_` a gap that also hides what is behind it
 */
const SIGNS = '.#+o@_'

export const NOTHING = 0
export const COAT = 1
export const SHADE = 2
export const ACCENT = 3
const EYE = 4
const GAP = 5
const CODES: Readonly<Record<string, number>> = {
  '.': NOTHING,
  '#': COAT,
  '+': SHADE,
  o: ACCENT,
  '@': EYE,
  _: GAP,
}

/** A picture as numbers, row by row. */
export interface Cells {
  columns: number
  rows: number
  cells: Uint8Array
}

/**
 * `line` is for a blink, `arc` for joy, `bowl` for sleep, and `half` for somebody who is tired.
 * With `peek` only the last eye is open.
 */
export type Eyes = 'open' | 'half' | 'line' | 'arc' | 'bowl' | 'peek'

/** The lines of a picture, without the empty ones around it. */
const linesOf = (text: string) => {
  const lines = text.split(/\r?\n/).map((line) => line.trimEnd())
  const drawn = lines.slice(Math.max(0, lines.findIndex(Boolean)), lines.findLastIndex(Boolean) + 1)
  const margin = smallest(drawn.filter(Boolean).map((line) => line.search(/\S/)))
  return drawn.map((line) => line.slice(margin))
}

/** The most dots along a side of a picture. */
const MOST = 64

/** What is wrong with a picture, in words for the one who drew it, or an empty text. */
export function problemOf(text: unknown): string {
  if (typeof text !== 'string') return 'it is not a text'
  const lines = linesOf(text)
  if (!/[#+o@]/.test(lines.join(''))) return 'it has no dots. Draw them with "#"'
  if (lines.length > MOST || lines.some((line) => line.length > MOST))
    return `it is larger than ${MOST} by ${MOST} dots`
  for (const [row, line] of lines.entries()) {
    const wrong = [...line].findIndex((sign) => !SIGNS.includes(sign))
    if (wrong >= 0)
      return `"${[...line][wrong]}" in line ${row + 1}, column ${wrong + 1}, is not one of the signs . # + o @ _`
  }
  return ''
}

export function parse(text: string): Cells {
  const lines = linesOf(text)
  const columns = lines.reduce((most, line) => Math.max(most, line.length), 0)
  const cells = new Uint8Array(columns * lines.length)
  lines.forEach((line, row) => {
    for (let x = 0; x < line.length; x++) cells[row * columns + x] = CODES[line[x] ?? '.'] ?? 0
  })
  return { columns, rows: lines.length, cells }
}

/** Where each eye of a picture is. */
function eyesOf({ columns, cells }: Cells): number[][] {
  const seen = new Set<number>()
  const eyes: number[][] = []
  cells.forEach((code, start) => {
    if (code !== EYE || seen.has(start)) return
    const eye: number[] = []
    const next = [start]
    seen.add(start)
    for (let cell = next.pop(); cell !== undefined; cell = next.pop()) {
      eye.push(cell)
      const x = cell % columns
      for (const near of [
        x > 0 ? cell - 1 : -1,
        x < columns - 1 ? cell + 1 : -1,
        cell - columns,
        cell + columns,
      ]) {
        if (cells[near] !== EYE || seen.has(near)) continue
        seen.add(near)
        next.push(near)
      }
    }
    eyes.push(eye)
  })
  return eyes
}

/** The places of an eye that is shut, in a picture that is so many dots wide. */
function shut(eye: readonly number[], eyes: Eyes, columns: number): [x: number, y: number][] {
  const xs = eye.map((cell) => cell % columns)
  const ys = eye.map((cell) => Math.floor(cell / columns))
  const left = Math.min(...xs)
  const right = Math.max(...xs)
  const middle = Math.floor((Math.min(...ys) + Math.max(...ys) + 1) / 2)
  const between = eyes === 'arc' ? middle - 1 : middle
  const shape: [number, number][] = []
  for (let x = left; x <= right; x++) shape.push([x, between])
  if (eyes === 'line') return shape
  const ends = eyes === 'arc' ? middle : middle - 1
  return [...shape, [left - 1, ends], [right + 1, ends]]
}

/** The picture with eyes in it that look this way, by a dot at most. */
export function withEyes(picture: Cells, eyes: Eyes, lookX: number, lookY: number): Cells {
  const { columns, rows } = picture
  const found = eyesOf(picture)
  if (found.length === 0) return picture
  const cells = picture.cells.map((code) => (code === EYE ? COAT : code))
  found.forEach((eye, i) => {
    const mine = eyes === 'peek' ? (i === found.length - 1 ? 'open' : 'bowl') : eyes
    const top = Math.min(...eye.map((cell) => Math.floor(cell / columns)))
    const shape =
      mine === 'open' || mine === 'half'
        ? eye
            .map((cell): [number, number] => [cell % columns, Math.floor(cell / columns)])
            .filter(([, y]) => mine === 'open' || y > top)
            .map(([x, y]): [number, number] => [x + lookX, y + lookY])
        : shut(eye, mine, columns)
    for (const [x, y] of shape) {
      const at = y * columns + x
      if (x < 0 || y < 0 || x >= columns || y >= rows) continue
      // Never beside the head, where it would be a hole in what is behind.
      if (cells[at] !== NOTHING) cells[at] = GAP
    }
  })
  return { columns, rows, cells }
}

export function mirror({ columns, rows, cells }: Cells): Cells {
  return {
    columns,
    rows,
    cells: cells.map((_, i) => cells[i - 2 * (i % columns) + columns - 1] ?? 0),
  }
}

/** Puts one picture over another. */
export function paste(onto: Cells, { columns, rows, cells }: Cells, left: number, top: number) {
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const code = cells[row * columns + column] ?? 0
      const x = left + column
      const y = top + row
      if (code === NOTHING || x < 0 || y < 0 || x >= onto.columns || y >= onto.rows) continue
      onto.cells[y * onto.columns + x] = code === GAP ? NOTHING : code
    }
  }
}
