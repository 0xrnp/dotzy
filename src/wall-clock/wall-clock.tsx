import { Button } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  memo,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useNow, useZone } from '../dot-display/time'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { type Case, caseOf, cuckoo } from './case'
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
  /**
   * The outline of the clock. `sunburst` is a small round one with rays, `watch` has a strap, and
   * from the house of `cuckoo` a bird comes out on the hour, as often as it strikes, and by a press.
   */
  shape?: WallClockShape | undefined
  /** What stands on the dial: all numbers, every third, Roman ones, strokes, or only dots. */
  face?: WallClockFace | undefined
  /** With the hand that ticks. */
  seconds?: boolean | undefined
  /**
   * Hangs one under the clock, and two weights under a `cuckoo`. A `watch` has none. It rests when
   * the page or the visitor wants less movement.
   */
  pendulum?: boolean | undefined
  /** Height in pixels, without the pendulum. */
  size?: number | undefined
  /** The hand for seconds and the pendulum: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Names the button that a `cuckoo` is for the keyboard and for screen readers. */
  cuckooLabel?: string | undefined
}

const Paths = ({ of }: { of: readonly Dots[] }) =>
  of.map(({ size, path }) => <path key={`${size} ${path}`} d={path} strokeWidth={size} />)

/** Hundreds of dots that stay the same while the hands go around. */
const Back = memo(function Back({ dial, around }: { dial: Dial; around: Case | null }) {
  return (
    <>
      {around ? (
        <>
          <g className="dz-wall-clock-rim">
            <Paths of={around.body} />
          </g>
          <g>
            <Paths of={around.trim} />
          </g>
        </>
      ) : null}
      <g className="dz-wall-clock-rim">
        <Paths of={dial.rim} />
      </g>
      <g className="dz-wall-clock-face">
        <Paths of={dial.face} />
      </g>
    </>
  )
})

/** Seconds of one nod, and to come out and go in again. The nods themselves are in the CSS. */
const NOD = 0.9
const WAY = 0.7

/** How often the bird strikes now, and 0 while it is at home. */
function useCuckoo(lives: boolean, hour: number | null, minute: number, zone: string | undefined) {
  const { motion } = useDotzy()
  // Where less movement is asked for it comes only when it is called.
  const rings = lives && motion === 'lively'
  const [strikes, setStrikes] = useState(0)
  const last = useRef({ hour, zone })
  useEffect(() => {
    const before = last.current
    last.current = { hour, zone }
    if (!rings || hour === null || before.hour === null || minute !== 0) return
    // Somewhere else it is another hour, but none has gone by.
    if (before.hour !== hour && before.zone === zone) setStrikes(hour % 12 || 12)
  }, [rings, hour, minute, zone])
  useEffect(() => {
    if (strikes === 0) return
    const timer = setTimeout(() => setStrikes(0), (strikes * NOD + WAY) * 1000)
    return () => clearTimeout(timer)
  }, [strikes])
  return { strikes: lives ? strikes : 0, call: () => setStrikes((now) => now || 1) }
}

function Cuckoo({ strikes }: { strikes: number }) {
  const { room, bird, beak, left, right, hinge, feet } = useMemo(cuckoo, [])
  return (
    <g data-out={strikes > 0 || undefined} className="dz-wall-clock-cuckoo">
      <g className="dz-wall-clock-leaf" style={{ transformOrigin: `${-hinge}px 0` }}>
        <Paths of={left} />
      </g>
      <g className="dz-wall-clock-leaf" style={{ transformOrigin: `${hinge}px 0` }}>
        <Paths of={right} />
      </g>
      <g className="dz-wall-clock-perch" style={{ transformOrigin: `0 ${feet}px` }}>
        <g
          className="dz-wall-clock-nod"
          style={{ transformOrigin: `0 ${feet}px`, animationIterationCount: strikes || 1 }}
        >
          <g className="dz-wall-clock-room">
            <Paths of={room} />
          </g>
          <g className="dz-wall-clock-second">
            <Paths of={bird} />
          </g>
          <Paths of={beak} />
        </g>
      </g>
    </g>
  )
}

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
  cuckooLabel = 'Call the cuckoo',
  className,
  style,
  ...rest
}: WallClockProps) {
  const now = useNow(seconds)
  const locale = useLocale()
  const zone = useZone('WallClock', timeZone)
  const dial = useMemo(() => dialOf(shape, face), [shape, face])
  const around = useMemo(() => caseOf(shape), [shape])
  const { top, foot: below } = around ?? { top: dial.height, foot: dial.height }
  const hanging = useMemo(
    () => (pendulum && shape !== 'watch' ? pendulumOf(below) : null),
    [pendulum, shape, below],
  )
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
  const isCuckoo = shape === 'cuckoo'
  const { strikes, call } = useCuckoo(isCuckoo, written === null ? null : hour, minute, zone)
  // The weight swings wider than a narrow clock.
  const own = around?.width ?? dial.width
  const width = hanging ? Math.max(own, 46) : own
  const weights = hanging ? (around?.weights ?? null) : null
  const foot = Math.max(hanging?.foot ?? below, weights?.foot ?? 0)
  const scale = size / (top + below)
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
        viewBox={`${-width} ${-top} ${2 * width} ${top + foot}`}
        width={Math.round(2 * width * scale)}
        height={Math.round((top + foot) * scale)}
      >
        {hanging ? (
          <g className="dz-wall-clock-pendulum">
            <Paths of={hanging.dots} />
          </g>
        ) : null}
        {weights ? (
          <g className="dz-wall-clock-rim">
            <Paths of={weights.dots} />
          </g>
        ) : null}
        <Back dial={dial} around={around} />
        {isCuckoo ? <Cuckoo strikes={strikes} /> : null}
        {now === null ? null : (
          <g transform={`scale(${dial.scale})`}>
            <Hands of={dial.hands} hour={hour} minute={minute} second={seconds ? second : null} />
          </g>
        )}
        <path className="dz-wall-clock-hub" d="M0 0h0" strokeWidth={9 * dial.scale} />
      </svg>
      {isCuckoo ? (
        <Button className="dz-wall-clock-call" aria-label={cuckooLabel} onClick={call} />
      ) : null}
    </time>
  )
}
