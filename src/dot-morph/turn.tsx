import { Button } from '@base-ui/react/button'
import './turn.css'

export interface TurnProps {
  paused: boolean
  /** Names the button by what a press does. */
  label: string
  onPress: () => void
  onHold?: ((held: boolean) => void) | undefined
}

/** Stops and starts what moves by itself. Everybody must be able to, also without a pointer. */
export const Turn = ({ paused, label, onPress, onHold }: TurnProps) => (
  <Button
    className="dz-dot-turn"
    aria-label={label}
    data-paused={paused || undefined}
    onFocus={() => onHold?.(true)}
    onBlur={() => onHold?.(false)}
    onClick={onPress}
  >
    <svg viewBox="0 0 14 14" aria-hidden="true">
      <path d={paused ? 'M2 1v12l11-6z' : 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z'} />
    </svg>
  </Button>
)
