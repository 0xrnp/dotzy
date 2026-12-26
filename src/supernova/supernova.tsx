import { type ComponentPropsWithoutRef, useState } from 'react'
import type { Tone } from '../engine/wire'
import { SpaceView } from '../space/space-view'
import { Star } from './star'

export interface SupernovaProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /** Whether it has blown up, when the page decides it. */
  exploded?: boolean | undefined
  defaultExploded?: boolean | undefined
  onExplodedChange?: ((exploded: boolean) => void) | undefined
  /** How fast it burns and flies apart: 2 is twice as fast. It moves in `lively` motion only. */
  speed?: number | undefined
  /** One colour for the star, from dim to bright, instead of the colours of fire. */
  color?: Tone | undefined
  /** Said by a screen reader while the star burns. */
  burningText?: string | undefined
  /** Said by a screen reader once it has blown up. */
  explodedText?: string | undefined
  /** Says what the keys do. */
  turnLabel?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/**
 * A star that burns until somebody presses it. Then it falls in on itself, blows up and leaves a
 * pulsar in a cloud of threads. Press once more and it all runs back into a star.
 */
export function Supernova({
  label = 'Star',
  exploded: controlled,
  defaultExploded = false,
  onExplodedChange,
  speed = 1,
  color,
  burningText = 'The star burns.',
  explodedText = 'The star has blown up and left a pulsar.',
  turnLabel = 'Turn it with the arrow keys, blow it up or bring it back with Enter',
  pauseLabel = 'Stop the star',
  playLabel = 'Let the star go on',
  ...rest
}: SupernovaProps) {
  const [own, setOwn] = useState(defaultExploded)
  const exploded = controlled ?? own
  const change = () => {
    if (controlled === undefined) setOwn(!exploded)
    onExplodedChange?.(!exploded)
  }
  return (
    <SpaceView
      {...rest}
      name="dz-supernova"
      aria-label={label}
      make={(still) => new Star(still)}
      show={(star) => star.show({ speed, exploded, color, onPress: change })}
      speed={speed}
      turnLabel={turnLabel}
      pauseLabel={pauseLabel}
      playLabel={playLabel}
    >
      <span role="status" className="dz-hidden">
        {exploded ? explodedText : burningText}
      </span>
    </SpaceView>
  )
}
