import type { ComponentPropsWithoutRef } from 'react'
import type { Tone } from '../engine/wire'
import { SpaceView } from '../space/space-view'
import { SpaceSheet } from './sheet'

export interface SpacetimeProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** How many planets there are at the start. 8 at the most, and the oldest makes room for more. */
  planets?: number | undefined
  /** How fast they go around: 2 is twice as fast, and 0 stands. They move in `lively` motion only. */
  speed?: number | undefined
  /** The colour of the sun and of the dent that it makes, instead of gold. */
  color?: Tone | undefined
  /** Called when a planet has met another one or the sun, and both have become one. */
  onMeet?: (() => void) | undefined
  /** Says what the keys do. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/**
 * Gravity, as Einstein drew it: heavy things press a sheet of dots down, and others roll around
 * them. Press the sheet to drop a planet. When two meet, the sheet shakes.
 */
export function Spacetime({
  label = 'Planets on a sheet that bends under them',
  planets = 3,
  speed = 1,
  color,
  onMeet,
  turnLabel = 'Turn it with the arrow keys, drop a planet with Enter',
  pauseLabel = 'Stop the planets',
  playLabel = 'Let the planets go on',
  ...rest
}: SpacetimeProps) {
  return (
    <SpaceView
      {...rest}
      name="dz-spacetime"
      aria-label={label}
      make={(still) => new SpaceSheet(still)}
      show={(sheet) => sheet.show({ planets, speed, color, onMeet })}
      speed={speed}
      turnLabel={turnLabel}
      pauseLabel={pauseLabel}
      playLabel={playLabel}
    />
  )
}
