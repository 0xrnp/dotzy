export interface Scene {
  width: number
  height: number
  sky: string
  light: string
  land: string
  /** Where the sun or the moon is, as shares of the picture. */
  sun: readonly [x: number, y: number]
  /** Another number is another place. */
  seed: number
}

/** A landscape made of dots, for the demos. No picture is loaded from anywhere. */
export function scene({ width, height, sky, light, land, sun: [x, y], seed }: Scene): string {
  const hill = (base: number, tall: number, n: number) => {
    const points = Array.from({ length: 25 }, (_, i) => {
      const wave = Math.sin(i * 0.31 + seed * n) + 0.5 * Math.sin(i * 0.83 + seed * n * 1.7)
      return `L${(width * i) / 24} ${height * (base - (tall * wave) / 1.5)}`
    })
    return `M0 ${height}${points.join('')}L${width} ${height}Z`
  }
  const dots = (id: string, size: number, r: number, color: string) =>
    `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="${color}"/></pattern>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}"><defs>${dots('s', 34, 1.3, light)}${dots('m', 9, 3.6, light)}${dots('a', 12, 2.6, land)}${dots('b', 9, 3.1, land)}${dots('c', 7, 3.2, land)}</defs><rect width="100%" height="100%" fill="${sky}"/><rect width="100%" height="70%" fill="url(#s)"/><circle cx="${width * x}" cy="${height * y}" r="${Math.min(width, height) * 0.16}" fill="url(#m)"/>${[
    ['a', 0.62, 0.1],
    ['b', 0.74, 0.08],
    ['c', 0.88, 0.05],
  ]
    .map(
      ([id, base, tall], i) =>
        `<path d="${hill(Number(base), Number(tall), i + 1)}" fill="${sky}"/><path d="${hill(Number(base), Number(tall), i + 1)}" fill="url(#${id})"/>`,
    )
    .join('')}</svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}
