import type { ComponentPropsWithoutRef } from 'react'
import type { Tone } from '../engine/wire'
import { SpaceView } from '../space/space-view'
import { Hole } from './hole'

export interface BlackHoleProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** How fast the gas goes around: 2 is twice as fast, and 0 stands. It moves in `lively` motion only. */
  speed?: number | undefined
  /** One colour for the gas, from dim to bright, instead of the colours of fire. */
  color?: Tone | undefined
  /** Whether there are stars behind it, which its gravity moves aside. */
  sky?: boolean | undefined
  /** Called each time a star that somebody threw has gone in. */
  onSwallow?: (() => void) | undefined
  /** Says what the keys do. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/**
 * A black hole that bends the light of everything behind it. Turn it by hand, and throw stars at it
 * with a press: they are drawn out into a stream, fall in and make it flare up.
 */
export function BlackHole({
  label = 'Black hole',
  speed = 1,
  color,
  sky = true,
  onSwallow,
  turnLabel = 'Turn it with the arrow keys, throw a star with Enter',
  pauseLabel = 'Stop the black hole',
  playLabel = 'Let the black hole go on',
  ...rest
}: BlackHoleProps) {
  return (
    <SpaceView
      {...rest}
      name="dz-black-hole"
      aria-label={label}
      make={(still) => new Hole(still)}
      show={(hole) => hole.show({ speed, sky, color, onSwallow })}
      speed={speed}
      turnLabel={turnLabel}
      pauseLabel={pauseLabel}
      playLabel={playLabel}
    />
  )
}
