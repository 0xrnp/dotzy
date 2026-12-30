import type { Point } from '../engine/geometry'
import { curveDown } from '../picture/geometry'
import type { Plan, Sizes } from '../picture/stage'

export const WORD = 'word'
export const ROW = 'row'
export const hashKey = (nth: number) => `hash ${nth}`
/** From the word to a hash function. */
export const inKey = (nth: number) => `in ${nth}`
/** From a hash function to its place. */
export const outKey = (nth: number) => `out ${nth}`
/** Where the wire of a hash function ends. Only a spot to scroll to, so nothing stands there. */
export const spotKey = (nth: number) => `spot ${nth}`

const EDGE = 6
const AWAY = 4
const DROP = { hash: 34, row: 64 }
const GAP = { least: 8, most: 48 }

/** The word on top, the hash functions below it, and the row of bits at the bottom. */
export function arrangeFilter(
  /** Where each hash function leads. Empty without a word. */
  places: readonly number[],
  { bits, hashes }: { bits: number; hashes: number },
  sizes: Sizes,
  room: number,
): Plan {
  const word = sizes.node(WORD)
  const row = sizes.node(ROW)
  const boxes = Array.from({ length: hashes }, (_, i) => sizes.node(hashKey(i)))
  const wide = boxes.reduce((sum, { width }) => sum + width, 0)
  const tall = boxes.reduce((most, { height }) => Math.max(most, height), 0)
  const least = wide + (hashes - 1) * GAP.least
  const width = Math.max(room, row.width, word.width, least)
  // Over the row, which can be narrower than the page.
  const middle = Math.max(row.width, least, word.width) / 2
  const gap = Math.min(GAP.most, (Math.max(row.width, least) - wide) / Math.max(1, hashes - 1))

  const wordY = EDGE + word.height / 2
  const hashY = EDGE + word.height + DROP.hash + tall / 2
  const rowTop = hashY + tall / 2 + DROP.row
  const nodes = new Map<string, Point>([
    [WORD, [middle, wordY]],
    [ROW, [middle, rowTop + row.height / 2]],
  ])
  const paths = new Map<string, readonly Point[]>()
  let left = middle - (wide + (hashes - 1) * gap) / 2
  boxes.forEach((box, i) => {
    const x = left + box.width / 2
    left += box.width + gap
    nodes.set(hashKey(i), [x, hashY])
    const place = places[i]
    if (place === undefined) return
    paths.set(
      inKey(i),
      curveDown([middle, EDGE + word.height + AWAY], [x, hashY - box.height / 2 - AWAY]),
    )
    const to = middle - row.width / 2 + ((place + 0.5) * row.width) / bits
    nodes.set(spotKey(i), [to, rowTop])
    paths.set(outKey(i), curveDown([x, hashY + box.height / 2 + AWAY], [to, rowTop - AWAY]))
  })
  return { width, height: rowTop + row.height + EDGE, nodes, paths }
}
