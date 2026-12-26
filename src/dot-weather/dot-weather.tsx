import { type ComponentPropsWithoutRef, type MouseEvent, useEffect, useState } from 'react'
import { linesIn, WordWatch } from '../dot-field/words'
import { within } from '../dot-morph/scene'
import { StillPicture } from '../dot-morph/still'
import { Turn } from '../dot-morph/turn'
import { useScene } from '../dot-morph/use-scene'
import type { Tone } from '../engine/wire'
import { followFinger } from '../look/finger'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Hush } from '../particles/words'
import type { DotWeatherKind } from './sky'
import { Weather, type WeatherLook } from './weather'
import './dot-weather.css'

export interface DotWeatherProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  /** What the sky does. One weather goes over into the next softly. */
  weather?: DotWeatherKind | undefined
  /** With the moon and stars instead of the sun. */
  night?: boolean | undefined
  /** How strong it is: 0.4 is a light rain, 1 the usual, and 2 the most. */
  strength?: number | undefined
  /** How fast it moves: 2 is twice as fast, and 0 stands. It moves in `lively` motion only. */
  speed?: number | undefined
  /** One colour for sun, rain and lightning, instead of gold and blue. */
  color?: Tone | undefined
  /** Says the weather to those who do not see it. Empty when the words in front say it already. */
  label?: string | undefined
  /** Names the button that stops it. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const GOLD = 'var(--dz-weather-sun)'
const BLUE = 'var(--dz-weather-water)'

const NAMES: Readonly<Record<DotWeatherKind, string>> = {
  sun: 'Clear',
  clouds: 'Cloudy',
  rain: 'Rain',
  storm: 'Thunderstorm',
  snow: 'Snow',
  fog: 'Fog',
  wind: 'Windy',
}

/**
 * Weather behind its children. It answers the pointer, a storm strikes where it is pressed, and it
 * steps back behind words. It shows what it is told, and asks nobody for a forecast.
 */
export function DotWeather({
  weather = 'sun',
  night = false,
  strength = 1,
  speed = 1,
  color,
  label = Object.hasOwn(NAMES, weather) ? NAMES[weather] : '',
  pauseLabel = 'Stop the weather',
  playLabel = 'Let the weather move',
  className,
  children,
  onPointerMove,
  onPointerLeave,
  onPointerCancel,
  onClick,
  ...rest
}: DotWeatherProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const [paused, setPaused] = useState(false)
  const look: WeatherLook = {
    weather,
    night,
    strength,
    speed,
    sun: color ?? GOLD,
    water: color ?? BLUE,
  }
  const { box, canvas, held } = useScene(
    () => new Weather(),
    (scene) => scene.show(look),
    paused,
  )

  useEffect(() => {
    const [around, drawing, { scene, stage } = {}] = [
      box.current,
      canvas.current,
      held.current ?? {},
    ]
    if (!around || !drawing || !scene) return
    const words = new WordWatch(around, drawing, () => {
      const hush = new Hush(linesIn(around), drawing.getBoundingClientRect())
      scene.loud = (x, y) => hush.at(x, y)
      stage?.wake()
    })
    words.now()
    return () => words.destroy()
  }, [box, canvas, held])

  const point = (at: { clientX: number; clientY: number } | null) => {
    const { scene, stage } = held.current ?? {}
    scene?.pointer.to(at && stage ? stage.inside(at.clientX, at.clientY) : null)
    stage?.wake()
  }
  // It answers a click with dots and does nothing more, so the keyboard has nothing to miss here.
  const byHand = {
    onClick: (event: MouseEvent<HTMLDivElement>) => {
      onClick?.(event)
      // Not the keyboard on what is in it, and not the end of selecting words.
      if (event.detail === 0 || getSelection()?.isCollapsed === false) return
      const { target, clientX, clientY } = event
      // A press on a button in front is not a press on the sky.
      if (target instanceof Element && target.closest('a, button, input, select, textarea, label'))
        return
      const { scene, stage } = held.current ?? {}
      if (!scene || !stage) return
      scene.press(stage.inside(clientX, clientY))
      stage.wake()
    },
  }
  return (
    <div
      {...rest}
      ref={box}
      className={className ? `dz-dot-weather ${className}` : 'dz-dot-weather'}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        // A finger is followed by its touch events.
        if (event.pointerType !== 'touch') point(event)
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        point(null)
      }}
      onPointerCancel={(event) => {
        onPointerCancel?.(event)
        point(null)
      }}
      {...followFinger(point, rest)}
      {...byHand}
    >
      <span className="dz-dot-weather-dots" aria-hidden="true">
        <canvas ref={canvas} />
        {live ? null : (
          <StillPicture
            make={() => {
              const scene = new Weather()
              scene.show(look)
              return scene
            }}
            width={640}
            height={360}
            fill
          />
        )}
      </span>
      {label ? <span className="dz-hidden">{label}</span> : null}
      {children}
      {live && motion === 'lively' && within(speed, 0, 5, 1) > 0 ? (
        <Turn
          paused={paused}
          label={paused ? playLabel : pauseLabel}
          onPress={() => setPaused(!paused)}
        />
      ) : null}
    </div>
  )
}
