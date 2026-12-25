import { Button as BaseButton } from '@base-ui/react/button'
import { type ComponentPropsWithoutRef, useEffect, useId, useLayoutEffect, useRef } from 'react'
import type { DotMapConnection, DotMapPlace, DotMapRoute } from '../dot-map'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useDotzy } from '../look/provider'
import { type GlobeScene, GlobeStage } from './stage'
import './dot-globe.css'

export interface DotGlobePlace extends DotMapPlace {
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface DotGlobeProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the globe for assistive technology. */
  label: string
  /** What is marked, by latitude and longitude. The same as in a `DotMap`. */
  places?: readonly DotGlobePlace[] | undefined
  /** Wires over the ground between places, by their ids. */
  routes?: readonly DotMapRoute[] | undefined
  /** The colour of everything that has none of its own. Damage keeps the colour of damage. */
  color?: Tone | undefined
  /** Id of the place to turn to. The globe stays there until this is another one or empty. */
  focus?: string | undefined
  /** Whether it turns by itself, in `lively` motion only. It stands while somebody is at it. */
  turning?: boolean | undefined
  /** Makes every place a button. */
  onPlacePress?: ((id: string) => void) | undefined
  /** The text that assistive technology gets instead of the wires. */
  describe?:
    | ((place: DotGlobePlace, connections: readonly DotMapConnection[]) => string)
    | undefined
  /** Says how to turn it, for the keyboard. */
  turnLabel?: string | undefined
}

const WORDS: Record<Signal, string> = {
  idle: '',
  lit: '',
  live: 'working',
  busy: 'busy',
  done: 'done',
  strained: 'strained',
  failed: 'failed',
  down: 'down',
  open: 'not connected',
}

function describeInEnglish(
  { signal = 'idle' }: DotGlobePlace,
  connections: readonly DotMapConnection[],
): string {
  const list = connections
    .map(({ label, signal }) => (WORDS[signal] ? `${label} (${WORDS[signal]})` : label))
    .join(', ')
  return [WORDS[signal] && `Is ${WORDS[signal]}.`, list && `Connected to ${list}.`]
    .filter(Boolean)
    .join(' ')
}

const NO_PLACES: readonly DotGlobePlace[] = []
const NO_ROUTES: readonly DotMapRoute[] = []
const keyOf = ({ from, to }: DotMapRoute) => JSON.stringify([from, to])

/** The world as a ball of dots that turns, with places and the wires between them. */
export function DotGlobe({
  label,
  places = NO_PLACES,
  routes = NO_ROUTES,
  color,
  focus,
  turning = true,
  onPlacePress,
  describe = describeInEnglish,
  turnLabel = 'Turn it with the arrow keys',
  className,
  ...rest
}: DotGlobeProps) {
  const id = useId()
  const view = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const names = useRef(new Map<string, HTMLElement>())
  const stage = useRef<GlobeStage | null>(null)
  const { motion, revision } = useDotzy()

  // Of places and routes that are there twice, the first counts.
  const known = new Map<string, DotGlobePlace>()
  for (const place of places) if (!known.has(place.id)) known.set(place.id, place)
  const drawn = new Map<string, DotMapRoute>()
  for (const route of routes) {
    const { from, to } = route
    if (from !== to && known.has(from) && known.has(to) && !drawn.has(keyOf(route)))
      drawn.set(keyOf(route), route)
  }
  const missing = routes
    .flatMap(({ from, to }) => [from, to])
    .filter((id) => !known.has(id))
    .join(', ')
  const connections = new Map<string, DotMapConnection[]>()
  for (const { from, to, signal = 'idle' } of drawn.values()) {
    for (const [one, other] of [
      [from, to],
      [to, from],
    ] as const) {
      const found = known.get(other)
      if (!found) continue
      const list = connections.get(one) ?? []
      list.push({ label: found.label, signal })
      connections.set(one, list)
    }
  }

  const scene = (): GlobeScene => ({
    names: names.current,
    places: [...known.values()].map(({ id, at, signal = 'idle', color: own }) => ({
      id,
      at,
      signal,
      color: own ?? color,
    })),
    routes: [...drawn].map(([key, route]) => ({
      key,
      from: route.from,
      to: route.to,
      signal: route.signal ?? 'idle',
      color: route.color ?? color,
    })),
    focus,
    turning,
  })
  const first = useRef({ scene, motion })

  useLayoutEffect(() => {
    if (!view.current || !canvas.current) return
    const { scene, motion } = first.current
    const made = new GlobeStage(view.current, canvas.current, scene(), motion)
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

  useEffect(() => {
    if (missing && inDevelopment())
      console.warn(`DotGlobe: a route names a place that is not in \`places\`: ${missing}.`)
  }, [missing])

  // The arrow keys turn it, so it takes the focus.
  const byKey = { role: 'group', 'aria-label': turnLabel, tabIndex: 0 }

  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-dot-globe ${className}` : 'dz-dot-globe'}
    >
      <div ref={view} {...byKey} className="dz-dot-globe-view">
        <span className="dz-dot-globe-dots" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
        <ul>
          {[...known.values()].map((place, i) => {
            const { signal = 'idle' } = place
            const text = describe(place, connections.get(place.id) ?? [])
            const current = place.id === focus || undefined
            return (
              <li
                key={place.id}
                data-signal={signal}
                ref={(element) => {
                  if (element) names.current.set(place.id, element)
                  return () => {
                    names.current.delete(place.id)
                  }
                }}
              >
                {onPlacePress ? (
                  <BaseButton
                    className="dz-dot-globe-name"
                    disabled={place.disabled ?? false}
                    aria-current={current}
                    aria-describedby={text ? `${id}-${i}` : undefined}
                    onFocus={({ target }) => {
                      // Who goes on with the keyboard would otherwise be behind the world.
                      if (target.matches(':focus-visible')) stage.current?.face(place.id)
                    }}
                    onClick={() => {
                      stage.current?.ring(place.id)
                      onPlacePress(place.id)
                    }}
                  >
                    {place.label}
                  </BaseButton>
                ) : (
                  <span className="dz-dot-globe-name" aria-current={current}>
                    {place.label}
                  </span>
                )}
                {text ? (
                  <span
                    id={`${id}-${i}`}
                    className="dz-hidden"
                    hidden={Boolean(onPlacePress)}
                  >{` ${text}`}</span>
                ) : null}
              </li>
            )
          })}
        </ul>
      </div>
    </figure>
  )
}
