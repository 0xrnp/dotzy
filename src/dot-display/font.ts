/** A letter is this many dots high. */
export const HEIGHT = 7

/** The signs of each sheet, from left to right, and what they look like. */
const SHEETS: readonly (readonly [signs: string, drawing: string])[] = [
  [
    'ABCDEFGHI',
    `
.###. ####. .###. ####. ##### ##### .###. #...# ###
#...# #...# #...# #...# #.... #.... #...# #...# .#.
#...# #...# #.... #...# #.... #.... #.... #...# .#.
##### ####. #.... #...# ####. ####. #.### ##### .#.
#...# #...# #.... #...# #.... #.... #...# #...# .#.
#...# #...# #...# #...# #.... #.... #...# #...# .#.
#...# ####. .###. ####. ##### #.... .###. #...# ###`,
  ],
  [
    'JKLMNOPQR',
    `
....# #...# #.... #...# #...# .###. ####. .###. ####.
....# #..#. #.... ##.## #...# #...# #...# #...# #...#
....# #.#.. #.... #.#.# ##..# #...# #...# #...# #...#
....# ##... #.... #.#.# #.#.# #...# ####. #...# ####.
....# #.#.. #.... #...# #..## #...# #.... #.#.# #.#..
#...# #..#. #.... #...# #...# #...# #.... #..#. #..#.
.###. #...# ##### #...# #...# .###. #.... .##.# #...#`,
  ],
  [
    'STUVWXYZ',
    `
.###. ##### #...# #...# #...# #...# #...# #####
#...# ..#.. #...# #...# #...# #...# #...# ....#
#.... ..#.. #...# #...# #...# .#.#. .#.#. ...#.
.###. ..#.. #...# #...# #.#.# ..#.. ..#.. ..#..
....# ..#.. #...# #...# #.#.# .#.#. ..#.. .#...
#...# ..#.. #...# .#.#. ##.## #...# ..#.. #....
.###. ..#.. .###. ..#.. #...# #...# ..#.. #####`,
  ],
  [
    'abcdefghi',
    `
..... #.... .... ....# ..... ..## ..... #.... #
..... #.... .... ....# ..... .#.. ..... #.... .
.###. ####. .### .#### .###. #### .#### ####. #
....# #...# #... #...# #...# .#.. #...# #...# #
.#### #...# #... #...# ##### .#.. .#### #...# #
#...# #...# #... #...# #.... .#.. ....# #...# #
.#### ####. .### .#### .###. .#.. .###. #...# #`,
  ],
  [
    'jklmnopqr',
    `
..# #... #. ..... ..... ..... ..... ..... ....
... #... #. ..... ..... ..... ..... ..... ....
..# #..# #. ####. ####. .###. ####. .#### #.##
..# #.#. #. #.#.# #...# #...# #...# #...# ##..
..# ##.. #. #.#.# #...# #...# ####. .#### #...
#.# #.#. #. #.#.# #...# #...# #.... ....# #...
.#. #..# .# #.#.# #...# .###. #.... ....# #...`,
  ],
  [
    'stuvwxyz',
    `
.... .#.. ..... ..... ..... ..... ..... .....
.... .#.. ..... ..... ..... ..... ..... .....
.### #### #...# #...# #.#.# #...# #...# #####
#... .#.. #...# #...# #.#.# .#.#. #...# ...#.
.##. .#.. #...# #...# #.#.# ..#.. .#### ..#..
...# .#.. #...# .#.#. #.#.# .#.#. ....# .#...
###. ..## .#### ..#.. .#.#. #...# .###. #####`,
  ],
  [
    '0123456789',
    `
.###. ..#.. .###. .###. ...#. ##### .###. ##### .###. .###.
#...# .##.. #...# #...# ..##. #.... #...# ....# #...# #...#
#...# ..#.. ....# ....# .#.#. ####. #.... ...#. #...# #...#
#.#.# ..#.. ...#. ..##. #..#. ....# ####. ..#.. .###. .####
#...# ..#.. ..#.. ....# ##### ....# #...# .#... #...# ....#
#...# ..#.. .#... #...# ...#. #...# #...# .#... #...# #...#
.###. .###. ##### .###. ...#. .###. .###. .#... .###. .###.`,
  ],
  [
    ' .,:;!?\'"-_+=/\\|',
    `
... . .. . .. # .###. # #.# .... ..... ..... .... ..# #.. #
... . .. . .. # #...# # #.# .... ..... ..#.. .... ..# #.. #
... . .. # .# # ....# . ... .... ..... ..#.. #### .#. .#. #
... . .. . .. # ...#. . ... #### ..... ##### .... .#. .#. #
... . .. # .. # ..#.. . ... .... ..... ..#.. #### .#. .#. #
... . .# . .# . ..... . ... .... ..... ..#.. .... #.. ..# #
... # #. . #. # ..#.. . ... .... ##### ..... .... #.. ..# #`,
  ],
  [
    '()[]{}<>*#%&@$^~`',
    `
..# #.. ### ### ..# #.. ...# #... ..... .#.#. ##..# .##.. .###. ..#.. ..#.. ..... #.
.#. .#. #.. ..# .#. .#. ..#. .#.. ..#.. .#.#. ##..# #..#. #...# .#### .#.#. ..... .#
#.. ..# #.. ..# .#. .#. .#.. ..#. #.#.# ##### ...#. #.#.. #.### #.#.. #...# .#..# ..
#.. ..# #.. ..# #.. ..# #... ...# .###. .#.#. ..#.. .#... #.#.# .###. ..... #.##. ..
#.. ..# #.. ..# .#. .#. .#.. ..#. #.#.# ##### .#... #.#.# #.### ..#.# ..... ..... ..
.#. .#. #.. ..# .#. .#. ..#. .#.. ..#.. .#.#. #..## #..#. #.... ####. ..... ..... ..
..# #.. ### ### ..# #.. ...# #... ..... .#.#. #..## .##.# .###. ..#.. ..... ..... ..`,
  ],
  [
    '\u00b0\u00b7\u2026\u20b9\u20ac\u00a3\u00d7\u00df\u00e6\u00f8\u2007',
    `
.#. . ..... ##### ..### ..##. ..... .##.. ..... ..... .....
#.# . ..... ...#. .#... .#..# ..... #..#. ..... ..... .....
.#. . ..... ##### ####. .#... #...# #.#.. ##.#. .###. .....
... # ..... ...#. .#... ###.. .#.#. #..#. ..#.# #..## .....
... . ..... ###.. ####. .#... ..#.. #...# .#### #.#.# .....
... . ..... .#... .#... .#... .#.#. #...# #.#.. ##..# .....
... . #.#.# ..##. ..### ##### #...# #.##. .#.## .###. .....`,
  ],
]

/** The two free rows over a small letter. A capital has none, so there the mark is left out. */
const MARKS: Readonly<Record<string, readonly [string, string]>> = {
  '\u0300': ['.#...', '..#..'],
  '\u0301': ['...#.', '..#..'],
  '\u0302': ['..#..', '.#.#.'],
  '\u0303': ['.##.#', '#.##.'],
  '\u0308': ['.#.#.', '.....'],
  '\u030a': ['..#..', '..#..'],
  '\u030c': ['.#.#.', '..#..'],
}

/** Signs that look the same with this few dots. */
const SAME: Readonly<Record<string, string>> = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201c': '"',
  '\u201d': '"',
  '\u2010': '-',
  '\u2011': '-',
  '\u2012': '-',
  '\u2013': '-',
  '\u2014': '-',
  '\u2212': '-',
  '\u00a0': ' ',
  '\u202f': ' ',
}

type Glyph = readonly string[]

const glyphs = new Map<string, Glyph>()
for (const [signs, drawing] of SHEETS) {
  const rows = drawing.trim().split('\n')
  const cells = rows.map((row) => row.split(' '))
  for (const [i, sign] of [...signs].entries())
    glyphs.set(
      sign,
      cells.map((row) => row[i] ?? ''),
    )
}
/** For a sign that the font does not have. */
const UNKNOWN: Glyph = ['#####', '#...#', '#...#', '#...#', '#...#', '#...#', '#####']

export const hasSign = (sign: string): boolean =>
  glyphs.has(sign) || sign in SAME || glyphs.has(sign.normalize('NFD').charAt(0))

function draw(sign: string): Glyph {
  const known = glyphs.get(SAME[sign] ?? sign)
  if (known) return known
  const [letter = '', mark = ''] = sign.normalize('NFD')
  const base = glyphs.get(letter)
  if (!base) return UNKNOWN
  const over = MARKS[mark]
  const isFree = !`${base[0]}${base[1]}`.includes('#') || letter === 'i' || letter === 'j'
  if (!over || !isFree) return base
  const width = Math.max(base[2]?.length ?? 0, 3)
  const from = Math.max(0, Math.floor((5 - width) / 2))
  return base.map((row, i) =>
    i < 2
      ? (over[i] ?? '').slice(from, from + width)
      : row.padStart((width + row.length) >> 1, '.').padEnd(width, '.'),
  )
}

/** Dots from left to right, with one empty column after every sign. */
export interface Writing {
  columns: number
  /** Row by row, 1 for a lit dot. */
  lit: Uint8Array
}

/** A letter and its mark as one sign. In the names of files on a Mac they are two. */
const whole = (text: string) => text.normalize('NFC')

/** Writes one line. */
export function write(text: string): Writing {
  const signs = [...whole(text)].map(draw)
  const columns = Math.max(
    0,
    signs.reduce((sum, [row = '']) => sum + row.length + 1, -1),
  )
  const lit = new Uint8Array(columns * HEIGHT)
  let left = 0
  for (const sign of signs) {
    sign.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) if (row[x] === '#') lit[y * columns + left + x] = 1
    })
    left += (sign[0]?.length ?? 0) + 1
  }
  return { columns, lit }
}

/** Breaks a text into lines of at most `columns` dots, between words when it can. */
export function wrap(text: string, columns: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of whole(text).split(/\s+/).filter(Boolean)) {
    const longer = line ? `${line} ${word}` : word
    if (write(longer).columns <= columns) {
      line = longer
      continue
    }
    if (line) lines.push(line)
    line = ''
    for (const sign of word) {
      if (line && write(line + sign).columns > columns) {
        lines.push(line)
        line = ''
      }
      line += sign
    }
  }
  if (line) lines.push(line)
  return lines
}
