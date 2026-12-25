/** What the sky can do. */
export type DotWeatherKind = 'sun' | 'clouds' | 'rain' | 'storm' | 'snow' | 'fog' | 'wind'

/** How much of everything there is, from 0 to 1. One weather goes over into another one by these. */
export interface Sky {
  sun: number
  cloud: number
  /** How heavy the clouds are. */
  dark: number
  rain: number
  snow: number
  fog: number
  wind: number
  /** Lightning. */
  bolt: number
  night: number
}

const none = { sun: 0, cloud: 0, dark: 0, rain: 0, snow: 0, fog: 0, wind: 0, bolt: 0 }

const SKIES: Record<DotWeatherKind, Omit<Sky, 'night'>> = {
  sun: { ...none, sun: 1, cloud: 0.18, wind: 0.04 },
  clouds: { ...none, sun: 0.55, cloud: 0.72, wind: 0.08 },
  rain: { ...none, cloud: 0.86, dark: 0.45, rain: 0.62, wind: 0.14 },
  storm: { ...none, cloud: 1, dark: 1, rain: 1, wind: 0.42, bolt: 1 },
  snow: { ...none, cloud: 0.7, dark: 0.15, snow: 1, wind: 0.07 },
  fog: { ...none, sun: 0.3, fog: 1, wind: 0.05 },
  wind: { ...none, sun: 0.7, cloud: 0.4, wind: 1 },
}

/** `strength` is 1 for the usual, and up to 2. The sun shines for a name that is none. */
export function skyOf(kind: DotWeatherKind, night: boolean, strength: number): Sky {
  const sky = Object.hasOwn(SKIES, kind) ? SKIES[kind] : SKIES.sun
  const more = (n: number) => Math.min(1, n * strength)
  return {
    ...sky,
    rain: more(sky.rain),
    snow: more(sky.snow),
    fog: more(sky.fog),
    dark: more(sky.dark),
    wind: more(sky.wind),
    // A light rain still needs a cloud to fall from.
    cloud: Math.min(1, sky.cloud * (0.5 + 0.5 * strength)),
    night: night ? 1 : 0,
  }
}

const PARTS = ['sun', 'cloud', 'dark', 'rain', 'snow', 'fog', 'wind', 'bolt', 'night'] as const

/** Takes a sky nearer to another one. Returns true while it is on its way. */
export function change(sky: Sky, goal: Sky, share: number): boolean {
  let moving = false
  for (const part of PARTS) {
    const way = goal[part] - sky[part]
    if (share >= 1 || Math.abs(way) < 0.004) sky[part] = goal[part]
    else {
      sky[part] += way * share
      moving = true
    }
  }
  return moving
}
