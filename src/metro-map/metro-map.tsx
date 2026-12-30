import { Button as BaseButton } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  useEffect,
  useId,
  useMemo,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { Diagram, type DiagramLink } from '../picture/diagram'
import { Wire } from '../wire'
import { stationAt } from './keys'
import { planMap } from './layout'
import { DOT, hopKey, MARK, markId, nameId, placeMap, tagId } from './place'
import { type MetroLine, type MetroStation, readMap, signalsOf } from './read'
import { rideTracks } from './route'
import './metro-map.css'

export interface MetroMapLabels {
  /** Words for a signal, beside the name of a line. */
  signals: Partial<Record<Signal, string>>
  /** Where on a line that is, such as "slow from Harbour to Market". */
  stretch: (word: string, from: string, to: string) => string
  /** The stations of a line, for assistive technology. */
  stops: (names: string) => string
  /** The route begins with this line, or goes on with it. `trouble` is a word for a bad signal. */
  ride: (line: string, from: string, to: string, trouble: string | undefined) => string
  change: (line: string, at: string, to: string, trouble: string | undefined) => string
  /** No line leads from one station of the route to the next. */
  noWay: (from: string, to: string) => string
  /** At the end of the route. */
  sum: (stops: number, changes: number) => string
  /** Said for a station of the route. */
  onRoute: string
  /** Said when stations are no buttons, which say it themselves. */
  selected: (station: string) => string
  noLine: (stations: string) => string
}

export interface MetroMapProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the map for assistive technology. */
  label: string
  /** Their places are yours to choose. Lines are drawn level, upright and at 45 degrees. */
  stations: readonly MetroStation[]
  /** Lines that stop at the same two stations run beside each other. */
  lines: readonly MetroLine[]
  /**
   * Ids of the stations of a journey, or only of where it begins and ends. It lights up, and is
   * written out with every change. It goes around what is closed when there is another way.
   */
  route?: readonly string[] | undefined
  /** Makes every station a button. */
  onStationPress?: ((id: string) => void) | undefined
  /** Id of the station that the rest of the page is about. */
  selected?: string | undefined
  empty?: string | undefined
  labels?: Partial<MetroMapLabels> | undefined
}

/** Lines differ in strands as well, and every one has its name at an end. */
const TONES: readonly Tone[] = ['ink', 'series2', 'series3', 'series4', 'series5']
const STRANDS = [3, 2, 1] as const
const SWATCH = { taper: false, swell: 0.6, sag: 4, gap: 5, every: 60, sparks: 0 } as const

const SIGNALS: MetroMapLabels['signals'] = {
  live: 'running',
  busy: 'busy',
  done: 'done',
  strained: 'slow',
  failed: 'closed',
  down: 'closed',
  open: 'not open yet',
}
const TROUBLE: readonly Signal[] = ['open', 'strained', 'failed', 'down']

/** Lines and stations, in the places that you give them. */
export function MetroMap({
  label,
  stations: givenStations,
  lines: givenLines,
  route,
  onStationPress,
  selected,
  empty = 'No stations yet',
  labels,
  className,
  ...rest
}: MetroMapProps) {
  const id = useId()
  const locale = useLocale()
  const [focused, setFocused] = useState<string>()
  const count = (number: number, one: string, many: string) =>
    `${number.toLocaleString(locale)} ${number === 1 ? one : many}`
  const words: MetroMapLabels = {
    stretch: (word, from, to) => `${word} from ${from} to ${to}`,
    stops: (names) => `stops at ${names}`,
    ride: (line, from, to, trouble) =>
      `${line} from ${from} to ${to}${trouble ? ` (${trouble})` : ''}`,
    change: (line, at, to, trouble) =>
      `change at ${at} to ${line}, to ${to}${trouble ? ` (${trouble})` : ''}`,
    noWay: (from, to) => `no line from ${from} to ${to}`,
    sum: (stops, changes) =>
      `${count(stops, 'stop', 'stops')}, ${count(changes, 'change', 'changes')}.`,
    onRoute: 'on the route',
    selected: (station) => `selected: ${station}`,
    noLine: (stations) => `on no line: ${stations}`,
    ...labels,
    signals: { ...SIGNALS, ...labels?.signals },
  }

  // Both are often written inline, so they are compared by what is in them.
  const known = JSON.stringify([givenStations, givenLines])
  const { stations, tracks, problems, plan, place } = useMemo(() => {
    const read = readMap(...(JSON.parse(known) as [readonly MetroStation[], readonly MetroLine[]]))
    const plan = planMap(read.stations, read.tracks)
    return { ...read, plan, place: placeMap(read.stations, read.tracks, plan) }
  }, [known])
  useEffect(() => {
    if (!inDevelopment()) return
    for (const problem of problems) console.warn(`MetroMap: ${problem}.`)
  }, [problems])

  const nameOf = new Map(stations.map((station) => [station.id, station.label]))
  const labelOf = (station: string) => nameOf.get(station) ?? station
  const looks = new Map(
    tracks.map((track, i) => {
      const { line } = track
      const color = line.color ?? TONES[i % TONES.length] ?? 'ink'
      const strands = STRANDS[i % STRANDS.length] ?? 3
      return [line.id, { line, color, strands, signals: signalsOf(track) }]
    }),
  )

  const legs = route
    ? rideTracks(
        tracks,
        route.filter((one) => nameOf.has(one)),
      )
    : []
  const lit = new Set(legs.flatMap(({ line, hops }) => hops.map((hop) => hopKey(line ?? '', hop))))
  const onRoute = new Set(legs.flatMap(({ stations }) => stations))
  const isChange = (i: number) => i > 0 && legs[i]?.line !== null && legs[i - 1]?.line !== null
  const sentence = legs.map(({ line, stations: stops, hops }, i) => {
    const [from, to] = [labelOf(stops[0] ?? ''), labelOf(stops.at(-1) ?? '')]
    const look = looks.get(line ?? '')
    if (line === null || !look) return words.noWay(from, to)
    const bad = TROUBLE.findLast((signal) => hops.some((hop) => look.signals[hop] === signal))
    const say = isChange(i) ? words.change : words.ride
    return say(look.line.label, from, to, bad && words.signals[bad])
  })
  const changes = legs.filter((_, i) => isChange(i)).length
  const travelled = legs.reduce((sum, { hops }) => sum + hops.length, 0)

  const links = tracks.flatMap(({ line, stops }) =>
    stops.slice(1).map((to, hop): DiagramLink => {
      const { color, strands, signals } = looks.get(line.id) ?? {}
      const key = hopKey(line.id, hop)
      const signal = signals?.[hop] ?? 'idle'
      return {
        key,
        from: markId(stops[hop] ?? to),
        to: markId(to),
        look: {
          signal: lit.has(key) && !TROUBLE.includes(signal) ? 'lit' : signal,
          strands: strands ?? 3,
          color,
        },
      }
    }),
  )

  // Along the lines, which is how one would read them out.
  const order = [...new Set([...tracks.flatMap(({ stops }) => stops), ...nameOf.keys()])]
  const active = [focused, selected, order[0]].find((one) => one !== undefined && nameOf.has(one))
  const buttonId = (station: string) => `${id}-${order.indexOf(station)}`
  const keyDown = (event: KeyboardEvent<HTMLElement>, station: string) => {
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const { key } = event
    const ends = { Home: order[0], End: order.at(-1) }
    const next =
      key === 'Home' || key === 'End' ? ends[key] : stationAt(key, station, stations, tracks)
    if (next === undefined && !key.startsWith('Arrow')) return
    event.preventDefault()
    if (next !== undefined) document.getElementById(buttonId(next))?.focus()
  }

  const nodes = [
    ...order.map((station) => {
      const mark = plan.marks.get(station)
      const lines = (mark?.lines ?? []).map((one) => looks.get(one)?.line.label ?? one)
      const changing = lines.length > 1
      const extra = changing ? MARK : DOT
      const shape = {
        className: 'dz-metro-map-mark',
        'data-changing': changing || undefined,
        'data-route': onRoute.has(station) || undefined,
        style: { width: (mark?.width ?? 0) + extra, height: (mark?.height ?? 0) + extra },
      }
      const said = [labelOf(station), ...lines, onRoute.has(station) ? words.onRoute : '']
      return {
        id: markId(station),
        content: onStationPress ? (
          <BaseButton
            id={buttonId(station)}
            className="dz-metro-map-station"
            aria-label={said.filter(Boolean).join(', ')}
            aria-current={station === selected || undefined}
            tabIndex={station === active ? 0 : -1}
            onFocus={() => setFocused(station)}
            onKeyDown={(event) => keyDown(event, station)}
            onClick={() => {
              setFocused(station)
              onStationPress(station)
            }}
          >
            <span {...shape} />
          </BaseButton>
        ) : (
          <span className="dz-metro-map-station" data-current={station === selected || undefined}>
            <span {...shape} />
          </span>
        ),
      }
    }),
    ...order.map((station) => {
      const props = {
        className: 'dz-metro-map-name',
        'aria-hidden': true,
        'data-aside': (legs.length > 0 && !onRoute.has(station)) || undefined,
        'data-current': station === selected || undefined,
      }
      return {
        id: nameId(station),
        // A press on the name is a press on the button that it belongs to.
        content: onStationPress ? (
          <label {...props} htmlFor={buttonId(station)}>
            {labelOf(station)}
          </label>
        ) : (
          <span {...props}>{labelOf(station)}</span>
        ),
      }
    }),
    ...tracks.flatMap(({ line, stops }) =>
      stops.length === 0
        ? []
        : [
            {
              id: tagId(line.id),
              content: (
                <span
                  aria-hidden="true"
                  className="dz-metro-map-tag"
                  style={
                    {
                      '--dz-metro-map-tone': cssColor(looks.get(line.id)?.color ?? 'ink'),
                    } as CSSProperties
                  }
                >
                  {line.label}
                </span>
              ),
            },
          ],
    ),
  ]

  const alone = order.filter((station) => !tracks.some(({ stops }) => stops.includes(station)))
  return (
    <figure
      {...rest}
      aria-label={label}
      className={className ? `dz-metro-map ${className}` : 'dz-metro-map'}
    >
      <div className="dz-metro-map-sheet">
        {' '}
        <Diagram
          label={label}
          nodes={nodes}
          links={links}
          place={place}
          focus={[selected ?? route?.[0] ?? []].flat().map(markId)}
          empty={empty}
          spoken={onStationPress !== undefined}
        />
      </div>
      <p role="status" className="dz-metro-map-route">
        {sentence.length > 0 ? `${sentence.join(', ')}. ${words.sum(travelled, changes)}` : null}
      </p>
      {onStationPress ? null : (
        <>
          {selected !== undefined && nameOf.has(selected) ? (
            <p className="dz-hidden">{words.selected(labelOf(selected))}</p>
          ) : null}
          {alone.length > 0 ? (
            <p className="dz-hidden">{words.noLine(alone.map(labelOf).join(', '))}</p>
          ) : null}
        </>
      )}
      {tracks.length > 0 ? (
        <ul className="dz-metro-map-lines">
          {tracks.map(({ line, stops }) => {
            const { signal = 'idle', note, stretches = [] } = line
            const look = looks.get(line.id)
            const facts = [
              { signal, text: [words.signals[signal], note].filter(Boolean).join(', ') },
              ...stretches
                .filter(({ from, to }) => stops.includes(from) && stops.includes(to))
                .map(({ from, to, signal, note }) => {
                  const word = words.signals[signal] ?? signal
                  const text = words.stretch(word, labelOf(from), labelOf(to))
                  return { signal, text: note ? `${text}, ${note}` : text }
                }),
            ].filter(({ text }) => text)
            return (
              <li key={line.id}>
                <Wire
                  className="dz-metro-map-swatch"
                  signal={signal}
                  color={look?.color}
                  options={{ ...SWATCH, strands: look?.strands ?? 3 }}
                />
                <span className="dz-metro-map-line">{line.label}</span>
                <span className="dz-hidden">, {words.stops(stops.map(labelOf).join(', '))}</span>
                {facts.map((fact) => (
                  <span key={fact.text} className="dz-metro-map-fact" data-signal={fact.signal}>
                    <span className="dz-hidden">, </span>
                    {fact.text}
                  </span>
                ))}
              </li>
            )
          })}
        </ul>
      ) : null}
    </figure>
  )
}
