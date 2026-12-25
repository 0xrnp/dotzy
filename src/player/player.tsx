import { Button } from '@base-ui/react/button'
import { Slider } from '@base-ui/react/slider'
import type { ComponentPropsWithoutRef, KeyboardEvent, ReactNode } from 'react'
import { Caption } from '../picture/caption'
import { Wire } from '../wire'
import { type Frame, StepContext } from './frame'
import { type PlayerHandle, usePlayer } from './use-player'
import './player.css'

export interface PlayerLabels {
  play: string
  pause: string
  back: string
  next: string
  /** Names the bar that goes through the steps. */
  step: string
  speed: string
  /** The place in the explanation. Counts from 1. */
  position: (step: number, length: number) => string
}

export interface PlayerProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  /**
   * The same frames as the pictures inside. The player reads only their number and captions. For
   * other input, give the player a new `key`, so that it starts at the first step.
   */
  frames: readonly Frame[]
  /** Pictures. They follow the player by themselves. A function gets the step, for anything else. */
  children?: ReactNode | ((step: number) => ReactNode)
  /** Names the group of controls. */
  label?: string | undefined
  /** Speed at the start. 2 is twice as fast. */
  speed?: number | undefined
  /** Starts over after the last step. */
  loop?: boolean | undefined
  /** From `usePlayer`, when the page around it has to know or change the step. */
  player?: PlayerHandle | undefined
  labels?: Partial<PlayerLabels> | undefined
}

const ENGLISH: PlayerLabels = {
  play: 'Play',
  pause: 'Pause',
  back: 'Step back',
  next: 'Step forward',
  step: 'Step',
  speed: 'Speed',
  position: (step, length) => `${step} of ${length}`,
}
const SPEEDS = [0.5, 1, 1.5, 2]
// As in a `Slider`: no running head, and a rate high enough to arrive within one frame.
const WIRE = { glow: 0 } as const
const AT_ONCE = 1e6

const SHAPES = {
  back: 'M11.5 3v10L4.5 8zM4 3v10',
  play: 'M4.5 2.5v11L13 8z',
  pause: 'M5 3v10M11 3v10',
  next: 'M4.5 3v10l7-5zM12 3v10',
}

const Shape = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg viewBox="0 0 16 16" aria-hidden="true">
    <path d={SHAPES[name]} />
  </svg>
)

/** Milliseconds it takes to look at a step and read what it says. */
const readingTime = (caption: string) => Math.max(1400, 700 + caption.length * 42)

/** Plays an explanation: one step after another, with the words for each step. */
export function Player({ player, ...props }: PlayerProps) {
  return player ? <Controls {...props} player={player} /> : <OwnPlayer {...props} />
}

function OwnPlayer({ speed, loop, ...props }: Omit<PlayerProps, 'player'>) {
  const { frames } = props
  const player = usePlayer({
    length: frames.length,
    speed,
    loop,
    stepTime: (step) => readingTime(frames[step]?.caption ?? ''),
  })
  return <Controls {...props} player={player} />
}

function Controls({
  frames,
  children,
  label = 'Explanation',
  player,
  labels,
  className,
  speed: _speed,
  loop: _loop,
  ...rest
}: PlayerProps & { player: PlayerHandle }) {
  const { step, length, playing, speed, ref } = player
  const words = { ...ENGLISH, ...labels }
  const last = length - 1
  const caption = frames[step]?.caption ?? ''
  const longest = frames.reduce((a, b) => (b.caption.length > a.length ? b.caption : a), '')
  const place = words.position(length === 0 ? 0 : step + 1, length)
  const toggle = playing ? player.pause : player.play

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    // The bar moves by itself with arrows, and a button is pressed with space.
    const onBar = event.target instanceof HTMLInputElement
    if (event.key === ' ' && onBar) toggle()
    else if (event.key === 'ArrowRight' && !onBar) player.next()
    else if (event.key === 'ArrowLeft' && !onBar) player.back()
    else return
    event.preventDefault()
  }

  return (
    <div {...rest} ref={ref} className={className ? `dz-player ${className}` : 'dz-player'}>
      <StepContext value={step}>
        {typeof children === 'function' ? children(step) : children}
      </StepContext>
      <div className="dz-player-words">
        <p role="status" className="dz-player-caption">
          <Caption>{caption}</Caption>
        </p>
        {/* Holds the height of the longest text, so the controls stay under the pointer. */}
        <p className="dz-player-caption" aria-hidden="true" data-room="">
          <Caption>{longest}</Caption>
        </p>
      </div>
      <fieldset className="dz-player-controls" aria-label={label} onKeyDown={onKeyDown}>
        <div className="dz-player-buttons">
          <Button
            className="dz-player-button"
            aria-label={words.back}
            disabled={step === 0}
            focusableWhenDisabled
            onClick={player.back}
          >
            <Shape name="back" />
          </Button>
          <Button
            className="dz-player-button"
            data-main=""
            aria-label={playing ? words.pause : words.play}
            disabled={length < 2}
            focusableWhenDisabled
            onClick={toggle}
          >
            <Shape name={playing ? 'pause' : 'play'} />
          </Button>
          <Button
            className="dz-player-button"
            aria-label={words.next}
            disabled={step >= last}
            focusableWhenDisabled
            onClick={player.next}
          >
            <Shape name="next" />
          </Button>
        </div>
        <Slider.Root<number>
          className="dz-player-bar"
          min={0}
          max={Math.max(1, last)}
          value={step}
          disabled={length < 2}
          onValueChange={player.goTo}
        >
          <Slider.Label className="dz-hidden">{words.step}</Slider.Label>
          <Slider.Control className="dz-player-control">
            <Slider.Track className="dz-player-track">
              <Wire
                className="dz-player-wire"
                value={last > 0 ? step / last : 0}
                rate={AT_ONCE}
                options={WIRE}
              />
              <Slider.Thumb className="dz-player-thumb" getAriaValueText={() => place} />
            </Slider.Track>
          </Slider.Control>
          <span className="dz-player-place" aria-hidden="true">
            {place}
          </span>
        </Slider.Root>
        <Button
          className="dz-player-button"
          data-text=""
          aria-label={`${words.speed} ${speed}×`}
          onClick={() => player.setSpeed(SPEEDS.find((one) => one > speed) ?? SPEEDS[0] ?? 1)}
        >
          {speed}×
        </Button>
      </fieldset>
    </div>
  )
}
