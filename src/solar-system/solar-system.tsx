import {
  type ComponentPropsWithoutRef,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { type SystemScene, SystemStage } from './stage'
import { STILL_BOX, stillOf } from './still'
import { arrange, known, type SolarBody, solarPlanets, timeOf } from './system'
import './solar-system.css'

export interface SolarSystemProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  label?: string | undefined
  /**
   * What goes around the middle: the parts of a product, a team, your projects. Our eight planets
   * when left out. Distances and sizes are squeezed so that all can be seen, and so are the
   * speeds, but their order is true.
   */
  bodies?: readonly SolarBody[] | undefined
  /** What is in the middle. */
  center?: string | undefined
  /** Shows every name for which there is room, and not only the one that is pointed at. */
  names?: boolean | undefined
  /** Id of the body that the view is with, when the page keeps it. `null` for none. */
  selected?: string | null | undefined
  defaultSelected?: string | null | undefined
  onSelectedChange?: ((id: string | null) => void) | undefined
  /** How fast it moves: 2 is twice as fast, and 0 stands. It moves in `lively` motion only. */
  speed?: number | undefined
  /**
   * Begins with our planets where they are on this day, from 1800 to 2050. These are the mean
   * longitudes that JPL gives for approximate positions (ssd.jpl.nasa.gov). The true place is up
   * to about 24 degrees away for Mercury, 11 for Mars and 6 for the others. A text with a time needs
   * its zone, such as `2026-12-25T18:00Z`, or a server and a browser take it for different times.
   */
  date?: Date | string | number | undefined
  /**
   * Colour of the light: the one in the middle, and the orbit that is pointed at. Our own sun is
   * gold, and a system of your own has the accent of the theme.
   */
  color?: Tone | undefined
  /** The text that assistive technology gets instead of the picture. `place` counts from the middle. */
  describe?: ((body: SolarBody, place: number, all: number) => string) | undefined
  /** On the button that leaves a body. */
  backLabel?: string | undefined
  /** Says how to turn it, for the keyboard. */
  turnLabel?: string | undefined
}

const describeInEnglish = (_: SolarBody, place: number, all: number) =>
  `Number ${place} of ${all} from the middle.`

/** Our solar system in dots, or one of your own. Press a body to go there and read about it. */
export function SolarSystem({
  label = 'Solar system',
  bodies = solarPlanets,
  center = 'Sun',
  names = false,
  selected: controlled,
  defaultSelected = null,
  onSelectedChange,
  speed = 1,
  date,
  color: given,
  describe = describeInEnglish,
  backLabel = 'Back',
  turnLabel = 'Turn it with the arrow keys',
  className,
  onKeyDown,
  ...rest
}: SolarSystemProps) {
  const id = useId()
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const middle = useRef<HTMLParagraphElement>(null)
  const buttons = useRef(new Map<string, HTMLElement>())
  const stage = useRef<SystemStage | null>(null)
  /** What had the focus in it when it left. */
  const left = useRef<HTMLElement | null>(null)
  /** The body whose words were shown last. */
  const shown = useRef<string | null>(null)
  const { motion, revision } = useDotzy()
  const live = useLive()
  const [own, setOwn] = useState(defaultSelected)

  const time = timeOf(date)
  const all = useMemo(() => known(bodies), [bodies])
  const planets = useMemo(() => arrange(all, time), [all, time])
  const belt = bodies === solarPlanets
  const color = given ?? (belt ? 'var(--dz-solar-sun)' : 'accent')
  const wanted = controlled === undefined ? own : controlled
  const chosen = all.find((body) => body.id === wanted)
  const still = useMemo(
    () => (live ? [] : stillOf(planets, belt, color)),
    [live, planets, belt, color],
  )
  // From the middle outwards, so the keyboard goes the same way as the eye.
  const inOrder = planets.flatMap(({ id, size }) => {
    const body = all.find((body) => body.id === id)
    // Where two are close to each other the smaller one can still be pressed. Sizes end below 4.
    return body ? [{ body, zIndex: Math.round((4 - size) * 20) }] : []
  })

  const select = (next: string | null) => {
    if (next === (chosen?.id ?? null)) return
    if (next === null && chosen) buttons.current.get(chosen.id)?.focus({ preventScroll: true })
    if (controlled === undefined) setOwn(next)
    onSelectedChange?.(next)
  }

  const scene = (): SystemScene => ({
    planets,
    day: time,
    belt,
    light: color,
    speed,
    names,
    chosen: chosen?.id ?? null,
    buttons: buttons.current,
    center: middle.current,
  })
  const first = useRef({ scene, motion })

  useLayoutEffect(() => {
    if (left.current && !left.current.isConnected) view.current?.focus({ preventScroll: true })
    left.current = null
  })
  // Without a list of what it follows, because it compares with what was shown before.
  useEffect(() => {
    const before = shown.current
    shown.current = chosen?.id ?? null
    if (before === null || chosen || before !== wanted) return
    setOwn(null)
    onSelectedChange?.(null)
  })

  useLayoutEffect(() => {
    if (!view.current || !canvas.current) return
    const { scene, motion } = first.current
    const made = new SystemStage(view.current, canvas.current, scene(), motion)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])

  useLayoutEffect(() => stage.current?.setMotion(motion), [motion])
  // After every render, because the stage itself finds out what is different.
  useLayoutEffect(() => stage.current?.show(scene()))
  useEffect(() => stage.current?.refresh(revision), [revision])

  // The arrow keys turn it, so it takes the focus.
  const byKey = { role: 'group', 'aria-label': turnLabel, tabIndex: 0 }

  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-solar ${className}` : 'dz-solar'}
      onKeyDown={(event) => {
        onKeyDown?.(event)
        if (event.key !== 'Escape' || event.defaultPrevented || !chosen) return
        // Not also the dialog that it may be in.
        event.stopPropagation()
        select(null)
      }}
    >
      <div ref={view} {...byKey} className="dz-solar-view">
        <span className="dz-solar-dots" aria-hidden="true">
          <canvas ref={canvas} />
          {live ? null : (
            <svg viewBox={STILL_BOX}>
              <title>{label}</title>
              {still.map(({ key, tone, strength, size, path }) => (
                <path
                  key={key}
                  d={path}
                  style={{ stroke: cssColor(tone), strokeWidth: size, opacity: strength }}
                />
              ))}
            </svg>
          )}
        </span>
        <p ref={middle} className="dz-solar-center">
          <span className="dz-solar-name">{center}</span>
        </p>
        <ul>
          {inOrder.map(({ body, zIndex }, i) => {
            const open = body.id === chosen?.id
            const text = describe(body, i + 1, inOrder.length)
            return (
              <li
                key={body.id}
                ref={(element) => {
                  return () => {
                    // It may leave together with what has the focus.
                    if (element?.contains(document.activeElement)) left.current = element
                  }
                }}
              >
                <button
                  type="button"
                  className="dz-solar-body"
                  style={{ zIndex }}
                  aria-expanded={open}
                  aria-describedby={text ? `${id}-${i}` : undefined}
                  ref={(element) => {
                    if (element) buttons.current.set(body.id, element)
                    return () => {
                      buttons.current.delete(body.id)
                    }
                  }}
                  onClick={() => select(open ? null : body.id)}
                >
                  <span className="dz-solar-name">{body.name}</span>
                </button>
                {text ? (
                  <span id={`${id}-${i}`} className="dz-hidden">
                    {text}
                  </span>
                ) : null}
                {open ? (
                  <div className="dz-solar-said">
                    <strong>{body.name}</strong>
                    {body.content ? <div>{body.content}</div> : null}
                    <Button variant="quiet" onClick={() => select(null)}>
                      {backLabel}
                    </Button>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      </div>
    </figure>
  )
}
