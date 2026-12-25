/** Red, green and blue from 0 to 255. */
export type Rgb = readonly [number, number, number]
/** Hue in degrees, then saturation and brightness from 0 to 1. */
export type Hsv = readonly [number, number, number]
export type ColorFormat = 'hex' | 'oklch'

const clamp = (n: number, max = 1) => Math.min(max, Math.max(0, n))
const byte = (n: number) => Math.round(clamp(n) * 255)

export function toHsv([r, g, b]: Rgb): Hsv {
  const max = Math.max(r, g, b)
  const range = max - Math.min(r, g, b)
  if (range === 0) return [0, 0, max / 255]
  const sixth =
    max === r ? ((g - b) / range + 6) % 6 : max === g ? (b - r) / range + 2 : (r - g) / range + 4
  return [sixth * 60, range / max, max / 255]
}

export function fromHsv([h, s, v]: Hsv): Rgb {
  const part = (n: number) => {
    const k = (n + h / 60) % 6
    return byte(v - v * s * clamp(Math.min(k, 4 - k)))
  }
  return [part(5), part(3), part(1)]
}

const linear = ([r, g, b]: Rgb): Rgb => [toLinear(r / 255), toLinear(g / 255), toLinear(b / 255)]
const toLinear = (n: number) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
const fromLinear = (n: number) => (n <= 0.0031308 ? n * 12.92 : 1.055 * n ** (1 / 2.4) - 0.055)

/** The matrices are those of CSS Color 4. */
function toOklch(rgb: Rgb): readonly [number, number, number] {
  const [r, g, b] = linear(rgb)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const light = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const c = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [light, Math.hypot(a, c), ((Math.atan2(c, a) * 180) / Math.PI + 360) % 360]
}

function fromOklch(light: number, chroma: number, hue: number): Rgb {
  const a = chroma * Math.cos((hue * Math.PI) / 180)
  const c = chroma * Math.sin((hue * Math.PI) / 180)
  const l = (light + 0.3963377774 * a + 0.2158037573 * c) ** 3
  const m = (light - 0.1055613458 * a - 0.0638541728 * c) ** 3
  const s = (light - 0.0894841775 * a - 1.291485548 * c) ** 3
  return [
    byte(fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s)),
    byte(fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s)),
    byte(fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s)),
  ]
}

const short = (n: number, places: number) => String(Number(n.toFixed(places)))

export function write(rgb: Rgb, format: ColorFormat): string {
  if (format === 'hex') return `#${rgb.map((n) => n.toString(16).padStart(2, '0')).join('')}`
  const [l, c, h] = toOklch(rgb)
  // A grey has no hue, and what is left of one is noise.
  const grey = c < 0.0005
  return `oklch(${short(l, 4)} ${grey ? 0 : short(c, 4)} ${grey ? 0 : short(h, 2)})`
}

const HEX = /^#(?:[\da-f]{3}|[\da-f]{6})$/i
const NUMBER = '([+-]?(?:\\d+(?:\\.\\d+)?|\\.\\d+)(?:e[+-]?\\d+)?)'
const OKLCH = new RegExp(
  `^oklch\\(\\s*${NUMBER}(%?)\\s+${NUMBER}\\s+${NUMBER}(?:deg)?\\s*\\)$`,
  'i',
)
const RGB = new RegExp(`^rgb\\(\\s*${NUMBER}[\\s,]+${NUMBER}[\\s,]+${NUMBER}\\s*\\)$`, 'i')

/** What needs no browser: what `write` writes, and what browsers answer with. */
export function parse(text: string): Rgb | null {
  const color = text.trim()
  if (HEX.test(color)) {
    const digits = color.slice(1)
    const pairs = digits.length === 3 ? digits.replace(/./g, '$&$&') : digits
    const at = (i: number) => Number.parseInt(pairs.slice(i, i + 2), 16)
    return [at(0), at(2), at(4)]
  }
  const [, l = '', percent, c = '', h = ''] = OKLCH.exec(color) ?? []
  if (l) return fromOklch(clamp(Number(l) / (percent ? 100 : 1)), Number(c), Number(h))
  const [, r = '', g = '', b = ''] = RGB.exec(color) ?? []
  return r ? [byte(Number(r) / 255), byte(Number(g) / 255), byte(Number(b) / 255)] : null
}

let pixel: CanvasRenderingContext2D | null | undefined

/** Any CSS colour, as it is at this place of the page. Nothing for what is no colour. */
export function read(text: string, place: Element): Rgb | null {
  const own = parse(text)
  if (own) return own
  // Not colours, although CSS takes them in the place of one.
  if (/^(?:|inherit|initial|unset|revert|revert-layer|transparent)$/i.test(text.trim())) return null
  const probe = document.createElement('span')
  probe.style.color = text
  if (!probe.style.color) return null
  place.append(probe)
  const found = getComputedStyle(probe).color
  probe.remove()
  const plain = parse(found)
  if (plain) return plain
  if (pixel === undefined) {
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 1
    pixel = canvas.getContext('2d', { willReadFrequently: true })
  }
  if (!pixel) return null
  pixel.clearRect(0, 0, 1, 1)
  pixel.fillStyle = found
  pixel.fillRect(0, 0, 1, 1)
  const [r = 0, g = 0, b = 0, alpha = 0] = pixel.getImageData(0, 0, 1, 1).data
  return alpha === 0 ? null : [r, g, b]
}

const luminance = (rgb: Rgb) => {
  const [r, g, b] = linear(rgb)
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** From 1 for the same colour to 21 for black on white, as WCAG counts it. */
export function contrast(a: Rgb, b: Rgb): number {
  const [low = 0, high = 0] = [luminance(a), luminance(b)].sort((x, y) => x - y)
  return (high + 0.05) / (low + 0.05)
}
