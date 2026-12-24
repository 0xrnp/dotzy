export interface Run {
  y: number
  from: number
  to: number
}

/**
 * Cuts drawn letters into horizontal rows. Each stretch of ink in a row is one run.
 * `alpha` holds one value per pixel, row by row.
 */
export function findRuns(
  alpha: ArrayLike<number>,
  width: number,
  height: number,
  gap: number,
): Run[] {
  const runs: Run[] = []
  for (let y = gap / 2; y < height; y += gap) {
    const row = Math.floor(y) * width
    let from = -1
    for (let x = 0; x <= width; x++) {
      const inked = x < width && (alpha[row + x] ?? 0) > 127
      if (inked && from < 0) from = x
      else if (!inked && from >= 0) {
        if (x - from > 1) runs.push({ y, from, to: x })
        from = -1
      }
    }
  }
  return runs
}
