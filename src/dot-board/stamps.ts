/** A size of 1 touches the neighbours. This one fills the corners of its cell as well. */
export const WHOLE = Math.SQRT2

export interface Stamps {
  /** Every size from nothing to `WHOLE`, in this many steps. */
  steps: number
  /** How much of each pixel of a cell is covered, from 0 to 255. One cell after another. */
  cover: Uint8Array
  /** For every size, the pixels along each side of the cell that the dot does not reach. */
  margin: Uint8Array
}

/** Samples along each side of a pixel at the edge of a dot. */
const FINE = 5

function share(x: number, y: number, radius: number): number {
  let inside = 0
  for (let i = 0; i < FINE; i++) {
    for (let j = 0; j < FINE; j++) {
      const dx = x + (i + 0.5) / FINE
      const dy = y + (j + 0.5) / FINE
      if (dx * dx + dy * dy <= radius * radius) inside++
    }
  }
  return inside / (FINE * FINE)
}

/** Draws a dot in every size once, so that a frame only has to copy. `pitch` is in screen pixels. */
export function makeStamps(pitch: number): Stamps {
  const most = (pitch / 2) * WHOLE
  // An eighth of a pixel is less than the eye can follow, and large dots need fewer.
  const steps = Math.min(128, Math.ceil(most * 8))
  const cover = new Uint8Array((steps + 1) * pitch * pitch)
  const margin = new Uint8Array(steps + 1).fill(Math.ceil(pitch / 2))
  for (let step = 1, at = pitch * pitch; step <= steps; step++) {
    const radius = (most * step) / steps
    margin[step] = Math.max(0, Math.floor(pitch / 2 - radius))
    for (let y = 0; y < pitch; y++) {
      for (let x = 0; x < pitch; x++, at++) {
        const left = x - pitch / 2
        const top = y - pitch / 2
        const far = Math.hypot(left + 0.5, top + 0.5)
        if (far < radius - 0.75) cover[at] = 255
        else if (far < radius + 0.75) cover[at] = Math.round(255 * share(left, top, radius))
      }
    }
  }
  return { steps, cover, margin }
}
