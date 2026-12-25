import { land } from './land'

/** Latitude and longitude in degrees. */
export type LatLon = readonly [lat: number, lon: number]
export type Region = readonly [south: number, west: number, north: number, east: number]

/** Cut through the Bering Strait, so that no country is in two pieces. */
export const WORLD: Region = [-56, -169, 83.6, 191]

const SIGNS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_!#$%&()*+,./:;<=>?@[]^`{|}~'
const MORE = 12
const SHORT = SIGNS.length - MORE

let bits: Uint8Array | undefined

/** Undoes what `scripts/land.mjs` did: runs of bits that differ from the row above, or do not. */
function read(): Uint8Array {
  const { columns, rows, runs } = land
  const out = new Uint8Array(columns * rows)
  let at = 0
  let differs = 0
  let long: number[] = []
  for (const sign of runs) {
    const n = SIGNS.indexOf(sign)
    if (n >= SHORT) {
      long.push(n - SHORT)
      continue
    }
    const run = long.reduceRight((rest, part) => rest * MORE + part + SHORT, n)
    long = []
    for (let i = 0; i < run; i++, at++) out[at] = (out[at - columns] ?? 0) ^ differs
    differs ^= 1
  }
  return out
}

/** Degrees between two bits of the map. Dots closer than this show no more of a coast. */
export const FINEST = land.step

/** How much land there is around a place, from 0 to 1. Antarctica is not on the map. */
export function landAt(lat: number, lon: number): number {
  bits ??= read()
  const known = bits
  const { step, north, columns, rows } = land
  const y = (north - lat) / step - 0.5
  const x = ((((lon + 180) % 360) + 360) % 360) / step - 0.5
  const [row, column] = [Math.floor(y), Math.floor(x)]
  const bit = (r: number, c: number) =>
    r < 0 || r >= rows ? 0 : (known[r * columns + ((c + columns) % columns)] ?? 0)
  const across = (r: number) =>
    bit(r, column) * (1 - x + column) + bit(r, column + 1) * (x - column)
  return across(row) * (1 - y + row) + across(row + 1) * (y - row)
}

/** A place without a latitude and a longitude is nowhere, and does not take the page down. */
export const isPlace = (at: LatLon | undefined): at is LatLon =>
  Array.isArray(at) && Number.isFinite(at[0]) && Number.isFinite(at[1])

const RAD = Math.PI / 180
/** Miller's projection: the north is not as large as in Mercator's, nor as flat as without one. */
const up = (lat: number) => (1.25 * Math.asinh(Math.tan(0.8 * lat * RAD))) / RAD
const down = (y: number) => Math.atan(Math.sinh((y * RAD) / 1.25)) / RAD / 0.8

export interface Projection {
  /** Degrees from west to east. */
  wide: number
  /** Height of the map for a width of 1. */
  height: number
  /** Shares of the width, from the top left. */
  toMap: (at: LatLon) => [x: number, y: number]
  toEarth: (x: number, y: number) => [lat: number, lon: number]
}

export function project([south, west, north, east]: Region): Projection {
  const wide = east > west ? east - west : east - west + 360
  const middle = ((south + north) / 2) * RAD
  // So that a small country in the north has the shape it has on a globe.
  const stretch = Math.cos(0.8 * middle) / Math.cos(middle) / wide
  const top = up(north)
  return {
    wide,
    height: (top - up(south)) * stretch,
    toMap: (at) => {
      if (!isPlace(at)) return [Number.NaN, Number.NaN]
      const [lat, lon] = at
      const from = (((lon - west) % 360) + 360) % 360
      // Just west of the edge is nearer than all the way around.
      return [(from > (wide + 360) / 2 ? from - 360 : from) / wide, (top - up(lat)) * stretch]
    },
    toEarth: (x, y) => [down(top - y / stretch), west + x * wide],
  }
}

/** Says if a place is on the part of the world that a map shows. */
export function isOn({ toMap, height }: Projection, at: LatLon): boolean {
  const [x, y] = toMap(at)
  return x >= 0 && x < 1 && y >= 0 && y < height
}

/** Points on each side of a cell that say how much of it is land. */
const FINE = 4

/** How much of each dot is land, from 0 to 1. A coast has smaller dots. */
export function landUnder(map: Projection, columns: number, rows: number): Float32Array {
  const out = new Float32Array(columns * rows)
  const lats = Array.from(
    { length: rows * FINE },
    (_, i) => map.toEarth(0, (i + 0.5) / FINE / columns)[0],
  )
  const lons = Array.from(
    { length: columns * FINE },
    (_, i) => map.toEarth((i + 0.5) / FINE / columns, 0)[1],
  )
  lats.forEach((lat, y) => {
    lons.forEach((lon, x) => {
      if (landAt(lat, lon) < 0.5) return
      const dot = Math.floor(y / FINE) * columns + Math.floor(x / FINE)
      out[dot] = (out[dot] ?? 0) + 1 / (FINE * FINE)
    })
  })
  return out
}
