// Turns the land of the world into the bitmap of `DotMap`, in `src/dot-map/land.ts`.
//
//   node scripts/land.mjs path/to/ne_110m_land.geojson
//
// The source is "Land" at 1:110m from Natural Earth (naturalearthdata.com), which is in the public
// domain. It is not kept here, because the bitmap is all the library needs.
import { readFileSync, writeFileSync } from 'node:fs'

/** Degrees that one bit covers. */
const STEP = Number(process.argv[3] ?? 0.75)
/** Antarctica is left out: it takes a third of the map, and hardly anybody lives there. */
const SOUTH = -57
const NORTH = 84
const MOST_BYTES = 4096
/** Safe in a string between single quotes. */
const SIGNS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!#$%&()*+,./:;<=>?@[]^`{|}~'

const [, , source] = process.argv
if (!source) throw new Error('Say where the land is: node scripts/land.mjs ne_110m_land.geojson')
const { features } = JSON.parse(readFileSync(source, 'utf8'))
const rings = features.flatMap(({ geometry: { type, coordinates } }) =>
  type === 'Polygon' ? coordinates : coordinates.flat(),
)

const columns = Math.round(360 / STEP)
const rows = Math.round((NORTH - SOUTH) / STEP)
const land = new Uint8Array(columns * rows)
for (let row = 0; row < rows; row++) {
  const lat = NORTH - (row + 0.5) * STEP
  const crossings = []
  for (const ring of rings) {
    for (let i = 1; i < ring.length; i++) {
      const [ax, ay] = ring[i - 1]
      const [bx, by] = ring[i]
      if (ay > lat !== by > lat) crossings.push(ax + ((lat - ay) / (by - ay)) * (bx - ax))
    }
  }
  crossings.sort((a, b) => a - b)
  // Between an odd and an even crossing there is land, so a lake is a hole.
  for (let i = 0; i + 1 < crossings.length; i += 2) {
    for (let column = 0; column < columns; column++) {
      const lon = -180 + (column + 0.5) * STEP
      if (lon >= crossings[i] && lon < crossings[i + 1]) land[row * columns + column] = 1
    }
  }
}

// Only what differs from the row above, as lengths of runs. Coasts differ little from row to row.
const runs = []
let length = 0
let same = 0
for (let i = 0; i < land.length; i++) {
  const differs = land[i] ^ (land[i - columns] ?? 0)
  if (differs === same) length++
  else {
    runs.push(length)
    same = differs
    length = 1
  }
}
runs.push(length)

// One sign for a short run. The last signs say that more follows.
const more = 12
const short = SIGNS.length - more
let text = ''
for (const run of runs) {
  let rest = run
  while (rest >= short) {
    text += SIGNS[short + ((rest - short) % more)]
    rest = Math.floor((rest - short) / more)
  }
  text += SIGNS[rest]
}

const file = `// Written by scripts/land.mjs. Made with Natural Earth (naturalearthdata.com), public domain.
export const land = {
  step: ${STEP},
  north: ${NORTH},
  columns: ${columns},
  rows: ${rows},
  runs:
    '${text}',
}
`
console.log(
  `${columns} by ${rows}, ${land.reduce((a, b) => a + b, 0)} of land, ${file.length} bytes`,
)
if (file.length > MOST_BYTES) throw new Error(`More than ${MOST_BYTES} bytes. Use a larger step.`)
writeFileSync(new URL('../src/dot-map/land.ts', import.meta.url), file)
