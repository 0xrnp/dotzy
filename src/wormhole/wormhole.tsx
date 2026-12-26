import type { ComponentPropsWithoutRef } from 'react'
import type { Tone } from '../engine/wire'
import { SpaceView } from '../space/space-view'
import { Throat } from './throat'

export interface WormholeProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** How fast things go through it: 2 is twice as fast, and 0 stands. It moves in `lively` motion only. */
  speed?: number | undefined
  /** The colour of this side and of the other one, instead of gold and blue. */
  colors?: readonly [Tone, Tone] | undefined
  /** Called when light that somebody sent has come out on the other side. */
  onArrive?: (() => void) | undefined
  /** Says what the keys do. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/**
 * Two skies joined by a tunnel, with stars that fall through it. Turn it by hand to look down, and
 * press it to send a ring of light to the other side.
 */
export function Wormhole({
  label = 'Wormhole',
  speed = 1,
  colors,
  onArrive,
  turnLabel = 'Turn it with the arrow keys, send light with Enter',
  pauseLabel = 'Stop the wormhole',
  playLabel = 'Let the wormhole go on',
  ...rest
}: WormholeProps) {
  return (
    <SpaceView
      {...rest}
      name="dz-wormhole"
      aria-label={label}
      make={(still) => new Throat(still)}
      show={(throat) => throat.show({ speed, colors, onArrive })}
      speed={speed}
      turnLabel={turnLabel}
      pauseLabel={pauseLabel}
      playLabel={playLabel}
    />
  )
}
