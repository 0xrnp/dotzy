import { type ComponentPropsWithoutRef, type CSSProperties, memo, useMemo, useRef } from 'react'
import { useNow, useZone } from '../dot-display/time'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import {
  type Dial,
  type Dots,
  dialOf,
  type Hands as HandDots,
  pendulumOf,
  type WallClockFace,
  type WallClockShape,
} from './dial'
import './wall-clock.css'

export interface WallClockProps
  extends Omit<ComponentPropsWithoutRef<'time'>, 'children' | 'dateTime'> {
  /** For example `Asia/Kolkata`. The visitor's own when left out, or when there is none like it. */
  timeZone?: string | undefined
  /** The outline of the clock. `sunburst` is a small round one with rays. */
  shape?: WallClockShape | undefined
  /** What stands on the dial: all numbers, every third, Roman ones, strokes, or only dots. */
  face?: WallClockFace | undefined
  /** With the hand that ticks. */
  seconds?: boolean | undefined
  /** Hangs one under the clock. It rests when the page or the visitor wants less movement. */
  pendulum?: boolean | undefined
  /** Height in pixels, without the pendulum. */
  size?: number | undefined
  /** The hand for seconds and the pendulum: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

const Paths = ({ of }: { of: readonly Dots[] }) =>
  of.map(({ size, path }) => <path key={`${size} ${path}`} d={path} strokeWidth={size} />)

/** Hundreds of dots that stay the same while the hands go around. */
const Back = memo(function Back({ dial }: { dial: Dial }) {
  return (
    <>
      <g className="dz-wall-clock-rim">
        <Paths of={dial.rim} />
      </g>
      <g className="dz-wall-clock-face">
        <Paths of={dial.face} />
      </g>
    </>
  )
})

/** Degrees that never jump back at twelve: always the short way from where the hand was. */
function useTurn(degrees: number): number {
  const turned = useRef(degrees)
  const way = (((degrees - turned.current) % 360) + 540) % 360
  turned.current += way - 180
  return turned.current
}

function Hands({
  of,
  hour,
  minute,
  second,
}: {
  of: HandDots
  hour: number
  minute: number
  second: number | null
}) {
  const turn = (degrees: number): CSSProperties => ({ transform: `rotate(${degrees}deg)` })
  const hourly = useTurn((hour % 12) * 30 + minute / 2)
  const minutely = useTurn(minute * 6 + (second ?? 0) / 10)
  const ticking = useTurn((second ?? 0) * 6)
  return (
    <>
      <g className="dz-wall-clock-hand" style={turn(hourly)}>
        <Paths of={of.hour} />
      </g>
      <g className="dz-wall-clock-hand" style={turn(minutely)}>
        <Paths of={of.minute} />
      </g>
      {second === null ? null : (
        <g className="dz-wall-clock-hand dz-wall-clock-second" style={turn(ticking)}>
          <Paths of={of.second} />
        </g>
      )}
    </>
  )
}

/** A clock with hands, made of dots. A server does not know the time, so there it has none. */
export function WallClock({
  timeZone,
  shape = 'round',
  face = 'numbers',
  seconds = true,
  pendulum = false,
  size = 220,
  color = 'accent',
  className,
  style,
  ...rest
}: WallClockProps) {
  const now = useNow(seconds)
  const locale = useLocale()
  const zone = useZone('WallClock', timeZone)
  const dial = useMemo(() => dialOf(shape, face), [shape, face])
  const hanging = useMemo(() => (pendulum ? pendulumOf(dial.height) : null), [pendulum, dial])
  const { said, parts } = useMemo(
    () => ({
      said: new Intl.DateTimeFormat(locale, { timeZone: zone, hour: 'numeric', minute: '2-digit' }),
      parts: new Intl.DateTimeFormat('en-GB', {
        timeZone: zone,
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
      }),
    }),
    [zone, locale],
  )

  const written = now === null ? null : parts.format(now * 1000)
  const [hour = 0, minute = 0, second = 0] = written?.split(':').map(Number) ?? []
  // The weight swings wider than a narrow clock.
  const width = hanging ? Math.max(dial.width, 46) : dial.width
  const foot = hanging?.foot ?? dial.height
  const scale = size / (2 * dial.height)
  return (
    <time
      {...rest}
      dateTime={written?.slice(0, 5)}
      className={className ? `dz-wall-clock ${className}` : 'dz-wall-clock'}
      data-shape={shape}
      style={{ '--dz-wall-clock-color': cssColor(color), ...style } as CSSProperties}
    >
      <span className="dz-hidden">{now === null ? null : said.format(now * 1000)}</span>
      <svg
        aria-hidden="true"
        viewBox={`${-width} ${-dial.height} ${2 * width} ${dial.height + foot}`}
        width={Math.round(2 * width * scale)}
        height={Math.round((dial.height + foot) * scale)}
      >
        {hanging ? (
          <g className="dz-wall-clock-pendulum">
            <Paths of={hanging.dots} />
          </g>
        ) : null}
        <Back dial={dial} />
        {now === null ? null : (
          <g transform={`scale(${dial.scale})`}>
            <Hands of={dial.hands} hour={hour} minute={minute} second={seconds ? second : null} />
          </g>
        )}
        <path className="dz-wall-clock-hub" d="M0 0h0" strokeWidth={9 * dial.scale} />
      </svg>
    </time>
  )
}
