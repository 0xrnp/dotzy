import type { ReactNode } from 'react'
import { itemsOf } from '../dot-map/shared'
import { largest, smallest } from '../engine/geometry'
import type { Tone } from '../engine/wire'

export interface SolarBody {
  id: string
  name: string
  /** How large it is beside the others. The Earth is 1. Large ones are squeezed. */
  size?: number | undefined
  /** How far away it is beside the others. The Earth is 1. In order when left out. */
  distance?: number | undefined
  /** Days for one turn around the middle. Follows from the distance when left out. */
  days?: number | undefined
  color?: Tone | undefined
  rings?: boolean | undefined
  /** How many small ones go around it, 6 at the most. */
  moons?: number | undefined
  /** Shown beside it when it is pressed. */
  content?: ReactNode
}

/**
 * The eight planets, to use with content or names of your own. Their colours are in the CSS, because
 * the colours of a theme are for code: in some of them no tone is sand, and Saturn would be green.
 */
export const solarPlanets: readonly SolarBody[] = [
  {
    id: 'mercury',
    name: 'Mercury',
    size: 0.38,
    distance: 0.39,
    days: 88,
    color: 'var(--dz-quiet)',
    content: 'The smallest planet, and the fastest. Its year takes 88 days.',
  },
  {
    id: 'venus',
    name: 'Venus',
    size: 0.95,
    distance: 0.72,
    days: 224.7,
    color: 'var(--dz-solar-venus)',
    content: 'The hottest planet. It turns so slowly that its day is longer than its year.',
  },
  {
    id: 'earth',
    name: 'Earth',
    size: 1,
    distance: 1,
    days: 365.25,
    color: 'var(--dz-solar-earth)',
    moons: 1,
    content: 'The only one with people on it, as far as we know.',
  },
  {
    id: 'mars',
    name: 'Mars',
    size: 0.53,
    distance: 1.52,
    days: 687,
    color: 'var(--dz-solar-mars)',
    content: 'A day here is only forty minutes longer than at home. A year is almost two of ours.',
  },
  {
    id: 'jupiter',
    name: 'Jupiter',
    size: 11.2,
    distance: 5.2,
    days: 4331,
    color: 'var(--dz-solar-jupiter)',
    moons: 4,
    content: 'More than twice as heavy as all the other planets together.',
  },
  {
    id: 'saturn',
    name: 'Saturn',
    size: 9.4,
    distance: 9.54,
    days: 10_747,
    color: 'var(--dz-solar-saturn)',
    rings: true,
    content: 'Its rings are mostly ice, wide enough for many Earths and only some metres thick.',
  },
  {
    id: 'uranus',
    name: 'Uranus',
    size: 4,
    distance: 19.2,
    days: 30_589,
    color: 'var(--dz-solar-uranus)',
    content: 'It lies on its side, so each pole has forty years of light and then forty of night.',
  },
  {
    id: 'neptune',
    name: 'Neptune',
    size: 3.9,
    distance: 30.1,
    days: 59_800,
    color: 'var(--dz-solar-neptune)',
    content: 'So far out that the light of the sun needs four hours to get there.',
  },
]

/**
 * Mean longitudes on 1 January 2000 at noon, and degrees in a century. From "Approximate Positions
 * of the Planets", ssd.jpl.nasa.gov/planets/approx_pos.html, table 1, for the years 1800 to 2050.
 * A mean longitude takes an orbit for a circle, so a planet can be this far from it: Mercury 24
 * degrees, Mars 11, Jupiter, Saturn and Uranus 6, and the others 2.
 */
const LONGITUDES: Readonly<Record<string, readonly [degrees: number, perCentury: number]>> = {
  mercury: [252.2503235, 149472.67411175],
  venus: [181.9790995, 58517.81538729],
  earth: [100.46457166, 35999.37244981],
  mars: [-4.55343205, 19140.30268499],
  jupiter: [34.39644051, 3034.74612775],
  saturn: [49.95424423, 1222.49362201],
  uranus: [313.23810451, 428.48202785],
  neptune: [-55.12002969, 218.45945325],
}
const NOON_2000 = Date.UTC(2000, 0, 1, 12)
const DAY = 86_400_000

const RAD = Math.PI / 180
const MOST_MOONS = 6

/** A body as it is drawn. Lengths are shares of the radius of the outermost orbit. */
export interface Planet {
  id: string
  orbit: number
  /** How large it is beside the Earth, squeezed. */
  size: number
  days: number
  /** Where it begins, in radians, against the clock when seen from the north. */
  start: number
  color: Tone
  rings: boolean
  moons: number
}

/** A number from a page that can be used as a length or a time. */
const good = (n: number | undefined): n is number =>
  typeof n === 'number' && Number.isFinite(n) && n > 0

/** Of bodies with the same id only the first counts. */
export function known(bodies: readonly SolarBody[]): SolarBody[] {
  const found = new Map<string, SolarBody>()
  for (const body of itemsOf(bodies)) if (!found.has(body.id)) found.set(body.id, body)
  return [...found.values()]
}

export function arrange(bodies: readonly SolarBody[], date: number | null): Planet[] {
  const far = bodies.map(({ distance }, i) => (good(distance) ? distance : i + 1))
  const order = far.map((_, i) => i).sort((a, b) => (far[a] ?? 0) - (far[b] ?? 0))
  const logs = far.map(Math.log)
  const [least, most] = [smallest(logs), largest(logs)]
  const planets: Planet[] = []
  order.forEach((at, rank) => {
    const body = bodies[at]
    if (!body) return
    const { id, size, days, color, rings, moons } = body
    const distance = far[at] ?? 1
    // Half of it is the true order of size, and half is an even step. With true distances the inner
    // planets would be one dot.
    const even = bodies.length > 1 ? rank / (bodies.length - 1) : 0.6
    const squeezed = most > least ? ((logs[at] ?? 0) - least) / (most - least) : even
    const turn = good(days) ? days : 365.25 * distance ** 1.5
    const place = LONGITUDES[id]
    let start = (rank * 137.5 + 40) * RAD
    if (date !== null) {
      const since = (date - NOON_2000) / DAY
      const degrees = place ? place[0] + (place[1] * since) / 36_525 : (360 * since) / turn
      start = (degrees % 360) * RAD
    }
    planets.push({
      id,
      orbit: 0.2 + 0.8 * (0.5 * even + 0.5 * squeezed),
      size: Math.min(20, good(size) ? size : 1) ** 0.42,
      days: Math.max(0.01, turn),
      start,
      color: color ?? 'ink',
      rings: rings === true,
      moons: good(moons) ? Math.min(MOST_MOONS, Math.floor(moons)) : 0,
    })
  })
  return planets
}

/** Milliseconds, or `null` for a date that is none. */
export function timeOf(date: Date | string | number | undefined): number | null {
  // A clock takes `null` for the first day of 1970, and throws on some others.
  if (!(date instanceof Date || typeof date === 'string' || typeof date === 'number')) return null
  const time = new Date(date).getTime()
  return Number.isFinite(time) ? time : null
}

/** Seconds that the Earth takes for a turn here. */
const YEAR = 42
/**
 * How far a planet has gone after `time` seconds. Who is faster stays faster, but by less: with the
 * true speeds Mercury would whirl while Neptune stands.
 */
export const gone = (days: number, time: number) =>
  (time * 2 * Math.PI) / (YEAR * Math.min(40, Math.max(0.05, Math.sqrt(days / 365.25))))
