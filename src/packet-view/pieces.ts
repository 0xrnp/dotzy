export interface PacketField {
  name: string
  /** How long it is. A whole number. */
  bits: number
  /** What it holds, for example `443` or `192.0.2.10`. */
  value?: string | number | undefined
  /** A sentence that explains it. */
  note?: string | undefined
  /** Its name, when left out. Two fields with the same name need ids. */
  id?: string | undefined
}

/** Bits in a row: 32 as in network documents, and less where the page is narrow. */
export const WIDTHS = [32, 16, 8] as const
export type Width = (typeof WIDTHS)[number]

export interface Piece {
  /** From the start of the packet, as it is drawn. */
  start: number
  bits: number
  /** Each for rows of 32, 16 and 8 bits. How many times wider than the piece its part of the row is. */
  share: Record<Width, number>
  /** 1 when another field stands to the left of it. */
  left: Record<Width, 0 | 1>
  /** 1 when another field, or nothing, stands above it. */
  top: Record<Width, 0 | 1>
}

export interface Placed {
  field: PacketField
  id: string
  /** Where it really starts, also after a field that is not drawn to its end. */
  start: number
  /** Where it is drawn. */
  drawn: number
  pieces: Piece[]
}

const inEach = <Value>(find: (width: Width) => Value): Record<Width, Value> => ({
  32: find(32),
  16: find(16),
  8: find(8),
})

/** Longer fields, such as a payload, are drawn up to this many bits. They keep the end of their row. */
const MOST = 256

/**
 * Cuts fields into pieces that never cross the end of a byte. So the same pieces fill rows of 32, 16
 * and 8 bits, and the style sheet alone decides between those.
 */
export function placeFields(fields: readonly PacketField[]): {
  placed: Placed[]
  problems: string[]
} {
  const placed: Placed[] = []
  const problems: string[] = []
  let start = 0
  let drawn = 0
  for (const field of fields) {
    const { name, bits, id = name } = field
    if (!Number.isSafeInteger(bits) || bits < 1) {
      problems.push(`"${name}" has ${bits} bits, but a field needs a whole number of them`)
      continue
    }
    if (placed.some((one) => one.id === id))
      problems.push(`there is more than one "${id}", so give each an id of its own`)
    const length = bits > MOST ? MOST - 32 + (bits % 32) : bits
    const end = drawn + length
    const pieces: Piece[] = []
    for (let at = drawn; at < end; ) {
      const next = Math.min(end, at - (at % 8) + 8)
      const size = next - at
      pieces.push({
        start: at,
        bits: size,
        share: inEach((width) => (Math.min(end, at - (at % width) + width) - at) / size),
        left: inEach((width) => (at === drawn && at % width !== 0 ? 1 : 0)),
        top: inEach((width) => (at - width >= drawn ? 0 : 1)),
      })
      at = next
    }
    placed.push({ field, id, start, drawn, pieces })
    start += bits
    drawn = end
  }
  return { placed, problems }
}

/** The field above or below, seen from the first piece of one. */
export function neighbour(
  placed: readonly Placed[],
  at: number,
  way: -1 | 1,
  width: number,
): number {
  const from = placed[at]
  if (!from) return at
  const covers = (place: number) =>
    placed.findIndex(
      ({ drawn, pieces }) =>
        place >= drawn && place < drawn + pieces.reduce((sum, { bits }) => sum + bits, 0),
    )
  // A field can be many rows high, and then the next row is still the same field.
  let place = from.drawn + way * width
  let found = covers(place)
  while (found === at) {
    place += way * width
    found = covers(place)
  }
  return found < 0 ? at : found
}
