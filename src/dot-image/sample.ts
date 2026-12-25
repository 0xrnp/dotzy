/** What a picture is like under each dot. */
export interface Sample {
  /** From 0 to 1, as the eye sees it. */
  light: Float32Array
  /** Red, green and blue of each dot, from 0 to 255. */
  color: Uint8Array
}

const toLinear = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2.2)
const toEye = (light: number) => light ** (1 / 2.2)

/** Averages the pixels under each dot. `pixels` is red, green, blue and alpha, row by row. */
export function sample(
  pixels: ArrayLike<number>,
  columns: number,
  rows: number,
  pitch: number,
): Sample {
  const count = columns * rows
  const light = new Float32Array(count)
  const color = new Uint8Array(count * 3)
  const sum = [0, 0, 0]
  for (let dot = 0; dot < count; dot++) {
    const column = dot % columns
    const row = (dot - column) / columns
    sum.fill(0)
    for (let y = 0; y < pitch; y++) {
      let at = ((row * pitch + y) * columns * pitch + column * pitch) * 4
      for (let x = 0; x < pitch; x++, at += 4)
        for (let k = 0; k < 3; k++) sum[k] = (sum[k] ?? 0) + (toLinear[pixels[at + k] ?? 0] ?? 0)
    }
    const [red = 0, green = 0, blue = 0] = sum.map((n) => n / (pitch * pitch))
    light[dot] = toEye(red * 0.2126 + green * 0.7152 + blue * 0.0722)
    color.set(
      [red, green, blue].map((n) => Math.round(toEye(n) * 255)),
      dot * 3,
    )
  }
  return { light, color }
}

/** Makes a flat picture use the whole range, without its few lightest and darkest dots. */
export function stretch(light: Float32Array): Float32Array {
  const sorted = light.toSorted()
  const low = sorted[Math.floor(sorted.length * 0.02)] ?? 0
  const high = sorted[Math.floor(sorted.length * 0.98)] ?? 1
  // A picture of one colour has nothing to stretch.
  if (high - low < 0.05) return light
  return light.map((n) => Math.min(1, Math.max(0, (n - low) / (high - low))))
}

/** The darkest parts keep a small dot, like a display that is off. */
const LEAST = 0.13

/**
 * The size of a dot for an area this light. Light dots on a dark page add light, and dark dots on a
 * light page take it away, so the two are not each other's opposite.
 */
export const sizeOf = (light: number, onDark: boolean): number =>
  Math.max(LEAST, onDark ? light ** 0.95 : (1 - light) ** 0.72)

/**
 * Splits a colour into how much light it needs and which. Light is what its strongest part says, and
 * ink on a light page is what its weakest part says, so a pale colour does not become nothing.
 */
export function ownColor(
  parts: readonly [red: number, green: number, blue: number],
  onDark: boolean,
): { light: number; full: [red: number, green: number, blue: number] } {
  const light = (onDark ? Math.max(...parts) : Math.min(...parts)) / 255
  // Not all the way, or a grey sky and a blue one would look alike.
  const gain = Math.min(4, (1 / Math.max(0.01, onDark ? light : 1 - light)) ** 0.7)
  const fuller = (n: number) => Math.round(onDark ? n * gain : 255 - (255 - n) * gain)
  const [red, green, blue] = parts
  return { light, full: [fuller(red), fuller(green), fuller(blue)] }
}

/** The part of a picture that fills a box of another shape, as `object-fit: cover` does. */
export function coverOf(
  width: number,
  height: number,
  boxWidth: number,
  boxHeight: number,
): [left: number, top: number, width: number, height: number] {
  const scale = Math.max(boxWidth / width, boxHeight / height)
  const [w, h] = [boxWidth / scale, boxHeight / scale]
  return [(width - w) / 2, (height - h) / 2, w, h]
}
