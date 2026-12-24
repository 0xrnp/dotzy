import type { Tone, WireLevels } from './wire'

/**
 * What a component says about itself. How that is drawn is up to the engine.
 *
 * - `idle`: nothing to report
 * - `lit`: chosen, or has the focus
 * - `live`: connected and healthy
 * - `busy`: working; pass a value when the length is known
 * - `done`: finished
 * - `strained`: working, but not well
 * - `failed`: a failure broke it here, and went no further
 * - `down`: a failure went straight through it
 * - `open`: not connected, on purpose
 */
export type Signal =
  'idle' | 'lit' | 'live' | 'busy' | 'done' | 'strained' | 'failed' | 'down' | 'open'

export interface Reading {
  levels: WireLevels
  tone: Tone
  essential: boolean
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const base: WireLevels = { lit: 0, flow: 0, snap: 0, weave: 0, bright: 1 }

export function readSignal(signal: Signal, value?: number): Reading {
  const lit = value === undefined ? undefined : clamp(value)
  const reading = (
    levels: Partial<WireLevels>,
    tone: Tone = 'accent',
    essential = false,
  ): Reading => ({
    levels: { ...base, ...levels },
    tone,
    essential,
  })
  switch (signal) {
    case 'idle':
      return reading({ lit: lit ?? 0 })
    case 'live':
      return reading({ flow: 1, lit: lit ?? 0 }, 'live')
    case 'busy':
      return lit === undefined ? reading({ flow: 1 }, 'busy', true) : reading({ lit }, 'busy')
    case 'lit':
      return reading({ lit: 1 })
    case 'done':
      return reading({ lit: 1 }, 'done')
    case 'strained':
      return reading({ weave: 1, flow: 1, lit: lit ?? 0 }, 'strain')
    case 'failed':
      return reading({ lit: lit ?? 0.5, snap: 1 }, 'hot')
    case 'down':
      return reading({ lit: lit ?? 1 }, 'hot')
    case 'open':
      return reading({ snap: 1 })
  }
}
