import { encode } from 'uqr'

/** Empty modules that every scanner needs around a code. */
export const QUIET = 4
/** The most characters that any code holds, which are digits. Longer texts are not even tried. */
const MOST = 7089

const LEVELS = { low: 'L', medium: 'M', quartile: 'Q', high: 'H' } as const
export type QRCodeCorrection = keyof typeof LEVELS

/** What one module is. The three `corner` squares are what a scanner looks for first. */
export const LIGHT = 0
export const DARK = 1
export const CORNER = 2

export interface Code {
  /** Modules along each side. */
  size: number
  /** Row by row: `LIGHT`, `DARK` or `CORNER`. */
  modules: Uint8Array
}

/** Null when the text is longer than a code can hold. */
export function codeOf(text: string, correction: QRCodeCorrection): Code | null {
  if (text.length > MOST) return null
  // Half of a character pair has no bytes of its own, and would throw.
  const whole = text.replace(/\p{Surrogate}/gu, '\uFFFD')
  let found: ReturnType<typeof encode>
  try {
    found = encode(whole, { ecc: LEVELS[correction], boostEcc: true, border: 0 })
  } catch (error) {
    if (error instanceof RangeError) return null
    throw error
  }
  const { size, data, types } = found
  const modules = new Uint8Array(size * size)
  // The type of a corner in `uqr`, which exports its names only as an enum without values.
  const position = 2
  for (let row = 0; row < size; row++)
    for (let column = 0; column < size; column++)
      if (data[row]?.[column])
        modules[row * size + column] = types[row]?.[column] === position ? CORNER : DARK
  return { size, modules }
}

/** The code as two SVG paths: the corners to fill, and dots, which are lines without a length. */
export function pathsOf({ size, modules }: Code): { corners: string; dots: string } {
  const square = (x: number, y: number, side: number) => `M${x} ${y}h${side}v${side}h${-side}z`
  // Whole shapes. Out of single squares they are uneven where a module is not whole pixels.
  const corners = [
    [QUIET, QUIET],
    [QUIET + size - 7, QUIET],
    [QUIET, QUIET + size - 7],
  ].map(([x = 0, y = 0]) => square(x, y, 7) + square(x + 1, y + 1, 5) + square(x + 2, y + 2, 3))
  let dots = ''
  modules.forEach((module, at) => {
    if (module !== DARK) return
    dots += `M${(at % size) + QUIET + 0.5} ${Math.floor(at / size) + QUIET + 0.5}h0`
  })
  return { corners: corners.join(''), dots }
}
