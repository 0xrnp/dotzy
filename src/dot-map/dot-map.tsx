import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
} from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useDotwork } from '../look/provider'
import { isOn, type LatLon, project, type Region, WORLD } from './geography'
import { MapStage } from './stage'
import './dot-map.css'

export interface DotMapPlace {
  id: string
  label: string
  /** Latitude and longitude in degrees, such as `[20.3, 85.8]`. */
  at: LatLon
  signal?: Signal | undefined
  disabled?: boolean | undefined
}

export interface DotMapRoute {
  from: string
  to: string
  signal?: Signal | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/** Another place that a route leads to or comes from. */
export interface DotMapConnection {
  label: string
  signal: Signal
}

export interface DotMapProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the map for assistive technology. */
  label: string
  /** What is marked, by latitude and longitude. */
  places?: readonly DotMapPlace[] | undefined
  /** Wires between places, by their ids. */
  routes?: readonly DotMapRoute[] | undefined
  /** The part to show, in degrees. The whole world when left out. */
  region?: Region | undefined
  /** The colour of everything that has none of its own. Damage keeps the colour of damage. */
  color?: Tone | undefined
  /** Makes every place that is on the map a button. */
  onPlacePress?: ((id: string) => void) | undefined
  /** Id of the place that the rest of the page is about. */
  selected?: string | undefined
  /** The text that assistive technology gets instead of the wires. */
  describe?: ((place: DotMapPlace, connections: readonly DotMapConnection[]) => string) | undefined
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
  { signal = 'idle' }: DotMapPlace,
  connections: readonly DotMapConnection[],
): string {
  const list = connections
    .map(({ label, signal }) => (WORDS[signal] ? `${label} (${WORDS[signal]})` : label))
    .join(', ')
  return [WORDS[signal] && `Is ${WORDS[signal]}.`, list && `Connected to ${list}.`]
    .filter(Boolean)
    .join(' ')
}

const NO_PLACES: readonly DotMapPlace[] = []
const NO_ROUTES: readonly DotMapRoute[] = []
const keyOf = ({ from, to }: DotMapRoute) => JSON.stringify([from, to])

/** A map of dots, with places and the wires between them. */
export function DotMap({
  label,
  places = NO_PLACES,
  routes = NO_ROUTES,
  region = WORLD,
  color,
  onPlacePress,
  selected,
  describe = describeInEnglish,
  className,
  ...rest
}: DotMapProps) {
  const id = useId()
  const view = useRef<HTMLDivElement>(null)
  const land = useRef<HTMLCanvasElement>(null)
  const wires = useRef<HTMLCanvasElement>(null)
  const names = useRef(new Map<string, HTMLElement>())
  const stage = useRef<MapStage | null>(null)
  const { motion, revision } = useDotwork()
  const first = useRef(motion)

  // Apps pass a new array on every render.
  const [south, west, north, east] = region
  const map = useMemo(() => project([south, west, north, east]), [south, west, north, east])

  const known = new Map(places.map((place) => [place.id, place]))
  const drawn = routes.filter(({ from, to }) => from !== to && known.has(from) && known.has(to))
  const missing = routes
    .flatMap(({ from, to }) => [from, to])
    .filter((id) => !known.has(id))
    .join(', ')

  useLayoutEffect(() => {
    if (!view.current || !land.current || !wires.current) return
    const parts = { view: view.current, land: land.current, wires: wires.current }
    const made = new MapStage(parts, first.current)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])

  useLayoutEffect(() => stage.current?.setMotion(motion), [motion])

  // After every render, because the stage itself finds out what is different.
  useLayoutEffect(() => {
    stage.current?.show({
      map,
      names: names.current,
      places: places.map(({ id, at, signal = 'idle' }) => ({ id, at, signal, color })),
      routes: drawn.map((route) => ({
        key: keyOf(route),
        from: route.from,
        to: route.to,
        signal: route.signal ?? 'idle',
        color: route.color ?? color,
      })),
    })
  })

  useEffect(() => stage.current?.refresh(revision), [revision])

  useEffect(() => {
    if (missing && inDevelopment())
      console.warn(`DotMap: a route names a place that is not in \`places\`: ${missing}.`)
  }, [missing])

  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dw-dot-map ${className}` : 'dw-dot-map'}
    >
      <div ref={view} className="dw-dot-map-view" style={{ aspectRatio: 1 / map.height }}>
        <span className="dw-dot-map-land" aria-hidden="true">
          <canvas ref={land} />
        </span>
        <span className="dw-dot-map-wires" aria-hidden="true">
          <canvas ref={wires} />
        </span>
        <ul>
          {places.map((place, i) => {
            const { signal = 'idle' } = place
            const connections = drawn.flatMap(({ from, to, signal = 'idle' }) => {
              const other = from === place.id ? to : to === place.id ? from : undefined
              const found = other === undefined ? undefined : known.get(other)
              return found ? [{ label: found.label, signal }] : []
            })
            const text = describe(place, connections)
            const current = place.id === selected || undefined
            // Nobody sees where the focus is on a place outside `region`, so there it is text.
            const press = isOn(map, place.at) ? onPlacePress : undefined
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
                {press ? (
                  <BaseButton
                    className="dw-dot-map-name"
                    disabled={place.disabled ?? false}
                    aria-current={current}
                    aria-describedby={text ? `${id}-${i}` : undefined}
                    onClick={() => {
                      stage.current?.ring(place.id)
                      press(place.id)
                    }}
                  >
                    {place.label}
                  </BaseButton>
                ) : (
                  <span className="dw-dot-map-name" aria-current={current}>
                    {place.label}
                  </span>
                )}
                {text ? (
                  <span
                    id={`${id}-${i}`}
                    className="dw-hidden"
                    hidden={Boolean(press)}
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
