/** One point of a stroke, and how hard a pen was pressed there, from 0 to 1. */
export type SignaturePoint = readonly [x: number, y: number, pressure?: number]

export interface DrawnSignature {
  kind: 'drawn'
  /** The size of the pad when it was drawn. The points are in its pixels. */
  width: number
  height: number
  strokes: readonly (readonly SignaturePoint[])[]
}

export interface TypedSignature {
  kind: 'typed'
  name: string
}

/** Plain JSON, to store and to show again at any size. */
export type Signature = DrawnSignature | TypedSignature

export interface Ink {
  weight: number
  d: string
}

const WEIGHT = 2.6
/** No screen is as large. What is further out is no point, and would only break the numbers. */
const FAR = 1e5
/** Where a typed name stands. The pad has the same shape. */
export const TYPED = { width: 500, height: 200, line: 140, size: 64, room: 440 } as const

const isNear = (n: unknown): n is number => Number.isFinite(n) && Math.abs(n as number) <= FAR
const round = (n: number) => Math.round(n * 100) / 100

function pointOf(point: unknown): SignaturePoint[] {
  if (!Array.isArray(point)) return []
  const [x, y, pressure] = point as unknown[]
  if (!isNear(x) || !isNear(y)) return []
  return [isNear(pressure) ? [x, y, Math.min(1, Math.max(0, pressure))] : [x, y]]
}

/** What can be shown of a value from anywhere. `null` when nothing is signed. */
export function clean(value: unknown): Signature | null {
  if (typeof value !== 'object' || value === null) return null
  const { kind, name, width, height, strokes } = value as Record<string, unknown>
  if (kind === 'typed') {
    return typeof name === 'string' && name.trim() ? { kind, name: name.trim() } : null
  }
  if (kind !== 'drawn' || !Array.isArray(strokes)) return null
  if (!isNear(width) || !isNear(height) || width <= 0 || height <= 0) return null
  const drawn = strokes
    .map((stroke) => (Array.isArray(stroke) ? stroke.flatMap(pointOf) : []))
    .filter((stroke) => stroke.length > 0)
  return drawn.length > 0 ? { kind, width, height, strokes: drawn } : null
}

/**
 * The two handles of the curve from `b` to `c`. It passes through every point and makes no loops
 * where they are far apart on one side and near on the other (a centripetal Catmull-Rom spline).
 */
function handles(a: SignaturePoint, b: SignaturePoint, c: SignaturePoint, d: SignaturePoint) {
  const before = Math.hypot(b[0] - a[0], b[1] - a[1])
  const here = Math.hypot(c[0] - b[0], c[1] - b[1])
  const after = Math.hypot(d[0] - c[0], d[1] - c[1])
  const handle = (next: number, near: number, far: number, side: number) => {
    if (side === 0 || here === 0) return near
    const root = Math.sqrt(side * here)
    const own = (2 * side + 3 * root + here) * near
    return (side * next - here * far + own) / (3 * (side + root))
  }
  return [
    handle(c[0], b[0], a[0], before),
    handle(c[1], b[1], a[1], before),
    handle(b[0], c[0], d[0], after),
    handle(b[1], c[1], d[1], after),
  ].map(round)
}

/** A line is thicker where a pen was pressed. In steps, so that few paths are needed. */
const weightOf = (pressure: number | undefined) =>
  pressure === undefined ? WEIGHT : Math.round(WEIGHT * (0.4 + 1.2 * pressure) * 5) / 5

/** The strokes as SVG paths, one for each weight. */
export function inkOf(strokes: readonly (readonly SignaturePoint[])[]): Ink[] {
  const paths = new Map<number, string[]>()
  const add = (weight: number, d: string) => {
    const path = paths.get(weight)
    if (path) path.push(d)
    else paths.set(weight, [d])
  }
  for (const points of strokes) {
    const [first] = points
    if (!first) continue
    // Not quite nothing, because some programs leave out a line without a length.
    if (points.length === 1) add(weightOf(first[2]), `M${round(first[0])} ${round(first[1])}h.01`)
    let last: number | undefined
    for (const [i, b] of points.entries()) {
      const c = points[i + 1]
      if (!c) break
      const pressure = b[2] === undefined || c[2] === undefined ? undefined : (b[2] + c[2]) / 2
      const weight = weightOf(pressure)
      const curve = `C${handles(points[i - 1] ?? b, b, c, points[i + 2] ?? c).join(' ')} ${round(c[0])} ${round(c[1])}`
      add(weight, weight === last ? curve : `M${round(b[0])} ${round(b[1])}${curve}`)
      last = weight
    }
  }
  return [...paths].map(([weight, d]) => ({ weight, d: d.join('') }))
}

/** How large a name is written, so that a long one fits. A server cannot measure it. */
export function lettersOf(name: string): { size: number; length?: number } {
  let wide = 0
  for (const sign of name) {
    if (!/\p{M}/u.test(sign)) wide += (sign.codePointAt(0) ?? 0) < 0x1100 ? 0.6 : 1
  }
  const size = TYPED.room / Math.max(wide, 0.6)
  return size >= TYPED.size ? { size: TYPED.size } : { size: round(size), length: TYPED.room }
}

const SIGNS: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&apos;',
}
/** Also without the signs that no XML can hold. */
const escaped = (text: string) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '')
    .replace(/[&<>"']/g, (sign) => SIGNS[sign] ?? '')

/**
 * The signature as the text of an SVG file, in the colour of the text around it, or black in a file
 * of its own. It can be used on a server, also with a value that someone has sent: what is no
 * signature gives an empty text, and nothing in it can become markup.
 */
export function signatureToSvg(value: Signature | null | undefined): string {
  const signature = clean(value)
  if (!signature) return ''
  const { width, height } = signature.kind === 'drawn' ? signature : TYPED
  const open = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"`
  if (signature.kind === 'typed') {
    const { size, length } = lettersOf(signature.name)
    const squeezed = length ? ` textLength="${length}" lengthAdjust="spacingAndGlyphs"` : ''
    return `${open}><text x="${TYPED.width / 2}" y="${TYPED.line}" text-anchor="middle" font-family="Recursive, cursive" font-style="italic" font-size="${size}" fill="currentColor"${squeezed}>${escaped(signature.name)}</text></svg>`
  }
  const paths = inkOf(signature.strokes)
    .map(({ weight, d }) => `<path stroke-width="${weight}" d="${d}"/>`)
    .join('')
  return `${open} fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${paths}</svg>`
}
