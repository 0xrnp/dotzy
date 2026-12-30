import { Button as BaseButton } from '@base-ui/react/button'
import { DirectionProvider } from '@base-ui/react/direction-provider'
import { Slider } from '@base-ui/react/slider'
import {
  type ComponentProps,
  type KeyboardEvent,
  type ReactNode,
  type Ref,
  useId,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import type { Tone } from '../engine/wire'
import { useDirection } from '../form/direction'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import { timesIn } from './times'
import { useAudio } from './use-audio'
import { Wave } from './wave'
import './audio-player.css'

export interface AudioPlayerLabels {
  play: string
  pause: string
  /** Names the play button once the sound is over. */
  again: string
  /** Gets the number of seconds, such as "10 seconds". */
  back: (seconds: string) => string
  forward: (seconds: string) => string
  /** Names the bar. */
  place: string
  /** What the bar says. Both are times in words. */
  position: (time: string, length: string) => string
  /** Gets the speed, such as "1.5×". */
  speed: (speed: string) => string
  mute: string
  unmute: string
  loading: string
  /** In place of the length, for a stream that has no end. */
  live: ReactNode
  failed: ReactNode
  retry: ReactNode
}

const LABELS: AudioPlayerLabels = {
  play: 'Play',
  pause: 'Pause',
  again: 'Play again',
  back: (seconds) => `Back ${seconds}`,
  forward: (seconds) => `Forward ${seconds}`,
  place: 'Place',
  position: (time, length) => `${time} of ${length}`,
  speed: (speed) => `Speed ${speed}`,
  mute: 'Mute',
  unmute: 'Sound on',
  loading: 'Loading',
  live: 'Live',
  failed: 'This sound cannot be played.',
  retry: 'Try again',
}

export interface AudioPlayerProps
  extends Omit<
    ComponentProps<'audio'>,
    'children' | 'className' | 'color' | 'controls' | 'preload' | 'ref' | 'src' | 'style'
  > {
  /** Classes of your own, added to those of the box. All other props go to the `<audio>`. */
  className?: string | undefined
  style?: ComponentProps<'fieldset'>['style']
  /** The `<audio>` inside. Give the same ref to a `DotBeat` as its `source`, and it hears it. */
  ref?: Ref<HTMLAudioElement> | undefined
  /** Address of the sound. Without one the play button waits. */
  src?: string | undefined
  /** What it is, such as the title of an episode. It names the player too. */
  label: ReactNode
  /**
   * How loud the sound is from its start to its end, as numbers from 0 to 1. The bar is its picture
   * then. `peaksOf` works them out of a file. Without them the bar is a wire.
   */
  peaks?: readonly number[] | undefined
  /** Seconds it takes, if you know. Then the length is there before anything is loaded. */
  duration?: number | undefined
  /**
   * What is loaded before play: `none`, or `metadata` for the length. Left out, it is `none` if you
   * give a `duration`.
   */
  preload?: 'none' | 'metadata' | undefined
  /** Speed at the start. 2 is twice as fast. */
  speed?: number | undefined
  /** Pauses the other players of the page that are `alone` too, when this one begins. */
  alone?: boolean | undefined
  color?: Tone | undefined
  /** How times are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  labels?: Partial<AudioPlayerLabels> | undefined
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 2]
const JUMP = 10
// No running head while the wire is only a gauge.
const WIRE = { glow: 0 } as const
const AT_ONCE = 1e6
// A wire fills from the left.
const MIRRORED = { transform: 'scaleX(-1)' }

const SHAPES = {
  play: 'M7 4v16l13-8z',
  pause: 'M8 5v14M16 5v14',
  sound: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  silent: 'M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zm12 0 5 5m0-5-5 5',
}
const Shape = ({ name }: { name: keyof typeof SHAPES }) => (
  <svg viewBox="0 0 24 24" aria-hidden="true" data-shape={name}>
    <path d={SHAPES[name]} />
  </svg>
)

/** Plays a sound: an episode, a voice note, a stream. It is loaded when somebody plays it. */
export function AudioPlayer({
  className,
  style,
  ref,
  src,
  label,
  peaks,
  duration,
  preload = duration === undefined ? 'metadata' : 'none',
  speed = 1,
  alone = false,
  color,
  locale: own,
  labels,
  ...rest
}: AudioPlayerProps) {
  const words = { ...LABELS, ...labels }
  const live = useLive()
  const locale = useLocale(own)
  const times = useMemo(() => timesIn(locale), [locale])
  const name = useId()
  const audio = useRef<HTMLAudioElement>(null)
  useImperativeHandle(ref, () => audio.current as HTMLAudioElement, [])
  const main = useRef<HTMLButtonElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const direction = useDirection(bar)
  /** Where the thumb is held. The sound goes there once it is let go. */
  const [held, setHeld] = useState<number | null>(null)
  const now = useAudio(audio, { src, speed, alone })
  const { playing, loading, ended, failed, muted } = now

  // A note that was just recorded says that it is endless, so the page may know better.
  const length = [now.duration, duration].find((one) => Number.isFinite(one) && Number(one) > 0)
  const endless = length === undefined && now.duration === Number.POSITIVE_INFINITY
  const time = Math.min(held ?? now.time, length ?? Number.POSITIVE_INFINITY)
  const share = length === undefined ? 0 : time / length

  const toggle = () => (playing ? audio.current?.pause() : now.play())
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key !== ' ' || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    toggle()
  }

  const state = failed ? 'failed' : loading ? 'busy' : ended && held === null ? 'done' : 'idle'
  const picture = peaks?.length ? (
    <Wave peaks={peaks} share={share} state={state} color={color} />
  ) : (
    <Wire
      className="dz-audio-wire"
      signal={endless && playing && state === 'idle' ? 'live' : state}
      value={state === 'idle' && !endless ? share : undefined}
      color={color}
      rate={held === null ? undefined : AT_ONCE}
      options={state === 'idle' && !endless ? WIRE : undefined}
    />
  )

  return (
    <fieldset
      className={className ? `dz-audio ${className}` : 'dz-audio'}
      style={style}
      aria-labelledby={name}
    >
      <div className="dz-audio-head">
        <span id={name} className="dz-audio-name">
          {label}
        </span>
        {live ? (
          <span className="dz-audio-time" aria-hidden={length !== undefined || undefined}>
            {times.clock(time, length)}
            {length !== undefined ? ` / ${times.clock(length)}` : null}
            {endless ? <span className="dz-audio-live">{words.live}</span> : null}
          </span>
        ) : null}
      </div>
      {/* Without scripts the browser's own controls play it. */}
      <audio {...rest} ref={audio} src={src || undefined} preload={preload} controls={!live} />
      {live ? (
        <>
          <DirectionProvider direction={direction}>
            <div ref={bar} className="dz-audio-bar" data-state={state}>
              {length === undefined ? (
                <div className="dz-audio-track" style={direction === 'rtl' ? MIRRORED : undefined}>
                  {picture}
                </div>
              ) : (
                <Slider.Root<number>
                  min={0}
                  max={length}
                  // An arrow key goes one step.
                  step={length < 30 ? 0.5 : 1}
                  largeStep={JUMP}
                  value={time}
                  onValueChange={setHeld}
                  onValueCommitted={(next) => {
                    setHeld(null)
                    now.seek(next)
                  }}
                >
                  <Slider.Control className="dz-audio-control">
                    <Slider.Track className="dz-audio-track">
                      <div
                        className="dz-audio-picture"
                        style={direction === 'rtl' ? MIRRORED : undefined}
                      >
                        {picture}
                      </div>
                      <Slider.Thumb
                        className="dz-audio-thumb"
                        data-wave={peaks?.length ? '' : undefined}
                        aria-label={words.place}
                        getAriaValueText={(_, value) =>
                          words.position(times.words(value), times.words(length))
                        }
                        onKeyDown={onKeyDown}
                      />
                    </Slider.Track>
                  </Slider.Control>
                </Slider.Root>
              )}
            </div>
          </DirectionProvider>
          <div className="dz-audio-buttons">
            <BaseButton
              ref={main}
              className="dz-audio-button"
              data-main=""
              aria-label={playing ? words.pause : ended ? words.again : words.play}
              aria-busy={loading || undefined}
              disabled={!src}
              focusableWhenDisabled
              onClick={toggle}
            >
              <Shape name={playing ? 'pause' : 'play'} />
            </BaseButton>
            {/* A note of a few seconds has nowhere to jump to. */}
            {length !== undefined && length > JUMP
              ? [-JUMP, JUMP].map((by) => (
                  <BaseButton
                    key={by}
                    className="dz-audio-button"
                    aria-label={(by < 0 ? words.back : words.forward)(times.words(JUMP))}
                    onClick={() => now.seek(Math.min(length, Math.max(0, time + by)))}
                  >
                    <bdi>{times.step(by)}</bdi>
                  </BaseButton>
                ))
              : null}
            {endless ? null : (
              <BaseButton
                className="dz-audio-button"
                data-end=""
                aria-label={words.speed(times.speed(now.speed))}
                onClick={() =>
                  now.setSpeed(SPEEDS.find((one) => one > now.speed) ?? SPEEDS[0] ?? 1)
                }
              >
                <bdi dir="ltr">{times.speed(now.speed)}</bdi>
              </BaseButton>
            )}
            <BaseButton
              className="dz-audio-button"
              data-end={endless ? '' : undefined}
              aria-label={muted ? words.unmute : words.mute}
              onClick={() => {
                if (audio.current) audio.current.muted = !muted
              }}
            >
              <Shape name={muted ? 'silent' : 'sound'} />
            </BaseButton>
          </div>
        </>
      ) : null}
      <div className="dz-audio-said">
        <span role="status" className={failed ? undefined : 'dz-hidden'}>
          {failed ? words.failed : loading ? words.loading : null}
        </span>
        {failed ? (
          <Button
            size="small"
            variant="quiet"
            onClick={() => {
              // This button goes away.
              main.current?.focus()
              now.play()
            }}
          >
            {words.retry}
          </Button>
        ) : null}
      </div>
    </fieldset>
  )
}
