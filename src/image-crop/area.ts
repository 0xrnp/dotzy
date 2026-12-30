import type { CSSProperties } from 'react'

/** A part of a picture. All four are shares of it, from 0 to 1, so they fit it at any size. */
export interface CropArea {
  /** From the left side of the picture. */
  x: number
  /** From its top. */
  y: number
  width: number
  height: number
}

/** Which sides move: -1 for left or top, 1 for right or bottom, 0 for none. */
export type Side = -1 | 0 | 1

/** What an area has to keep to. Sizes are shares of the picture, like those of the area. */
export interface Limits {
  /** Width of the picture for each pixel of its height. */
  ratio: number
  /** The height of an area for each part of its width, if it keeps its shape. */
  slope: number | undefined
  /** The largest there is with that shape. */
  most: { width: number; height: number }
  /** The smallest that was asked for. */
  least: { width: number; height: number }
  /** A hand cannot make it smaller than this, because then it could not be held any more. */
  floor: { width: number; height: number }
}

const FLOOR = 0.04

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))
const round = (n: number) => Math.round(n * 1e6) / 1e6
const rounded = ({ x, y, width, height }: CropArea): CropArea => ({
  x: round(x),
  y: round(y),
  width: round(width),
  height: round(height),
})

/** The area without anything else that came with it, or `null` for what is none. */
export function clean(area: CropArea | null | undefined): CropArea | null {
  if (!area) return null
  const { x, y, width, height } = area
  if (![x, y, width, height].every(Number.isFinite) || width <= 0 || height <= 0) return null
  return rounded(area)
}

export function limitsOf(
  picture: { width: number; height: number },
  aspect: number | undefined,
  minSize: number,
): Limits {
  const ratio = picture.width / picture.height
  const keeps = aspect !== undefined && Number.isFinite(aspect) && aspect > 0
  const slope = keeps ? ratio / aspect : undefined
  const wide = slope ? Math.min(1, 1 / slope) : 1
  const most = { width: wide, height: slope ? wide * slope : 1 }
  const sized = (pixels: number) => {
    const width = Math.min(most.width, pixels / picture.width)
    const height = Math.min(most.height, pixels / picture.height)
    if (!slope) return { width, height }
    const larger = Math.max(width, height / slope)
    return { width: larger, height: larger * slope }
  }
  const least = sized(Number.isFinite(minSize) ? Math.max(0, minSize) : 0)
  const floor = sized(FLOOR * Math.min(picture.width, picture.height))
  return { ratio, slope, most, least, floor }
}

/** The nearest area that keeps to the limits. Without one it is as large as can be. */
export function settle(area: CropArea | null, { slope, most, least }: Limits): CropArea {
  const { width: w, height: h } = area ?? most
  const { x, y } = area ?? { x: (1 - w) / 2, y: (1 - h) / 2 }
  // Not to the last digit, or an area would change a little each time that it is stored.
  const fits = !slope || Math.abs((w * slope) / h - 1) < 0.002
  const width = clamp(fits || !slope ? w : Math.min(w, h / slope), least.width, most.width)
  const height =
    slope && !(fits && width === w) ? width * slope : clamp(h, least.height, most.height)
  return rounded({
    x: clamp(x + (w - width) / 2, 0, 1 - width),
    y: clamp(y + (h - height) / 2, 0, 1 - height),
    width,
    height,
  })
}

export const moved = (area: CropArea, dx: number, dy: number): CropArea =>
  rounded({
    ...area,
    x: clamp(area.x + dx, 0, 1 - area.width),
    y: clamp(area.y + dy, 0, 1 - area.height),
  })

/** Where it begins on one axis, once it has another size. The side that is not held stays. */
function start(side: Side, at: number, size: number, next: number) {
  if (side === 0) return clamp(at + (size - next) / 2, 0, 1 - next)
  return side > 0 ? at : at + size - next
}

export function resized(
  area: CropArea,
  [sideX, sideY]: readonly [Side, Side],
  [dx, dy]: readonly [number, number],
  { ratio, slope, least, floor }: Limits,
): CropArea {
  const { x, y, width: w, height: h } = area
  const roomX = sideX === 0 ? 1 : sideX > 0 ? 1 - x : x + w
  const roomY = sideY === 0 ? 1 : sideY > 0 ? 1 - y : y + h
  // One that the page made smaller than the floor does not jump when it is touched.
  const lowX = Math.max(least.width, Math.min(floor.width, w))
  const lowY = Math.max(least.height, Math.min(floor.height, h))
  let width = w + sideX * dx
  let height = h + sideY * dy
  if (slope) {
    // The corner goes to the place on its diagonal that is nearest to the hand.
    if (sideX !== 0 && sideY !== 0) {
      width = (width * ratio ** 2 + height * slope) / (ratio ** 2 + slope ** 2)
    } else if (sideX === 0) width = height / slope
    const most = Math.min(roomX, roomY / slope)
    width = clamp(width, Math.min(lowX, most), most)
    height = width * slope
  } else {
    width = clamp(width, Math.min(lowX, roomX), roomX)
    height = clamp(height, Math.min(lowY, roomY), roomY)
  }
  return rounded({ x: start(sideX, x, w, width), y: start(sideY, y, h, height), width, height })
}

const percent = (n: number) => `${round(n * 100)}%`

/**
 * Styles for an `<img>` that show only this part of it. The box around the picture has the shape of
 * the area, `position: relative` and `overflow: hidden`. The picture itself does not change.
 * To cut it for good, with `w` and `h` as its full size:
 *
 * On a server: `sharp(file).autoOrient().extract({ left: x * w, top: y * h, width: width * w, height: height * h })`, in whole pixels.
 * On a canvas: `context.drawImage(image, x * w, y * h, width * w, height * h, 0, 0, size, size)`.
 */
export function cropStyle(area: CropArea | null | undefined): CSSProperties {
  const { x, y, width } = clean(area) ?? { x: 0, y: 0, width: 1 }
  return {
    position: 'absolute',
    top: 0,
    left: 0,
    width: percent(1 / width),
    maxWidth: 'none',
    height: 'auto',
    transform: `translate(${percent(-x)}, ${percent(-y)})`,
  }
}
