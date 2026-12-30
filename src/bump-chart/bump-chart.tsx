import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react'
import { styleOf } from '../chart/marks'
import { xTicks } from '../chart/model'
import { type ChartX, numberTicks } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { usePicked } from '../plot/picked'
import { writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import { type Climb, Climbs, heightAt, PAD } from './climbs'
import {
  type BumpChartRow,
  type BumpLine,
  type BumpModel,
  looksOf,
  MOST,
  momentsFor,
  readPlaces,
} from './places'
import './bump-chart.css'

export interface BumpChartLabels {
  place: string
  value: string
  /** Said when another one has the same place. */
  shared: string
  /** Said when it stood lower the moment before, and when it stood higher. */
  up: (count: string) => string
  down: (count: string) => string
  /** Heading of the names in the table for assistive technology. */
  name: string
  /** Under the picture, for lines that have no name at either end. */
  gone: (names: string) => string
  /** Under the picture, when some things are always below the last place that is drawn. */
  below: (count: string) => string
  /** Under the picture, when there are more moments than there is room for. */
  earlier: (count: string) => string
}

export interface BumpChartProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what the places are for. */
  label: ReactNode
  /**
   * When the places were taken: text, dates or numbers. They stand evenly spaced, and the last 200
   * are drawn at most, or fewer on a narrow page.
   */
  moments: readonly ChartX[]
  /**
   * One line each, with its values or its places. Equal values share a place, and the next one is
   * left out: 1, 2, 2, 4. Up to 12 lines each have a look of their own. Of more, only those with a
   * `color` stand out, or else the first five at the end, and the rest is quiet until it is read.
   */
  rows: readonly BumpChartRow[]
  /** The smallest value is the first, as with the time of a race. */
  leastFirst?: boolean | undefined
  /**
   * Draws only so many places. A line that falls below them has a gap there. All when left out, and
   * 40 when there are more rows than that.
   */
  top?: number | undefined
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Writes a moment. */
  formatX?: ((value: ChartX) => string) | undefined
  /** Height of the plot in pixels. Chosen by the number of places when left out. */
  height?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said where a thing is missing. */
  missingText?: string | undefined
  labels?: Partial<BumpChartLabels> | undefined
}

const LABELS: BumpChartLabels = {
  place: 'place',
  value: 'value',
  shared: 'shared',
  up: (count) => `up ${count}`,
  down: (count) => `down ${count}`,
  name: 'Name',
  gone: (names) => `Not there at the end: ${names}`,
  below: (count) => `${count} more are always further down.`,
  earlier: (count) => `${count} earlier ones are not drawn.`,
}

/** Width of a character in the names of the moments, in pixels. */
const CHARACTER = 8
/** Height of a place, and the most that all of them take when the page does not say. */
const EACH = 30
const TALLEST = 1200
/** Names closer than this would touch, so one of them goes. In pixels. */
const NAME = 16
/** So many names are written under the picture. */
const MANY = 8
/** Narrower than this, a name stands only at one end of its line. */
const ROOM_FOR_BOTH = 600
/** Under this width, in pixels, the numbers have no room beside the place that is read. */
const NARROW = 480
const percent = (share: number) => `${(share * 100).toFixed(3)}%`

/** Of its own, because it is not there while there is nothing to show. */
function Drawing(props: { climbs: readonly Climb[]; between: number; picked: string | null }) {
  const { climbs, between, picked } = props
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const drawn = useRef<Climbs | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!canvas.current) return
    const made = new Climbs(canvas.current, first.current)
    drawn.current = made
    return () => {
      made.destroy()
      drawn.current = null
    }
  }, [])
  useEffect(() => drawn.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => drawn.current?.update(climbs, between), [climbs, between])
  useEffect(() => drawn.current?.pick(picked), [picked])
  return (
    <span className="dz-bump-wires" style={{ inset: -PAD }} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

/** Those that have room, from the top. */
function apart<T extends { y: number }>(all: readonly T[], height: number): T[] {
  let edge = Number.NEGATIVE_INFINITY
  return all
    .toSorted((a, b) => a.y - b.y)
    .filter(({ y }) => {
      if (y * height < edge + NAME) return false
      edge = y * height
      return true
    })
}

function ticksOf({ first, last }: BumpModel, height: number): number[] {
  const count = last - first + 1
  if (count * NAME <= height) return Array.from({ length: count }, (_, i) => first + i)
  const some = numberTicks(first, last, Math.max(1, height / 40)).filter(Number.isInteger)
  return [...new Set([first, ...some])]
}

interface NamesProps {
  lines: readonly BumpLine[]
  /** The moment that they stand at. */
  at: 'start' | 'end'
  toY: (slot: number) => number
  height: number
  picked: string | null
}

function Names({ lines, at, toY, height, picked }: NamesProps) {
  const all = lines.flatMap(({ key, label, spots }) => {
    const slot = spots.at(at === 'start' ? 0 : -1)?.slot ?? null
    return slot === null ? [] : [{ key, label, y: toY(slot) }]
  })
  return apart(all, height).map(({ key, label, y }) => (
    <span
      key={key}
      className="dz-bump-name"
      data-picked={key === picked || undefined}
      data-back={(picked !== null && key !== picked) || undefined}
      style={{ top: percent(y) }}
      title={label}
    >
      {label}
    </span>
  ))
}

type Tell = (line: BumpLine, moment: number) => ReadoutRow[]

interface DataProps {
  lines: readonly BumpLine[]
  label: ReactNode
  words: BumpChartLabels
  moments: readonly { key: string; name: string }[]
  tell: Tell
}

const Data = memo(function Data({ lines, label, words, moments, tell }: DataProps) {
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{words.name}</th>
          {moments.map(({ key, name }) => (
            <th key={key} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.key}>
            <th scope="row">{line.label}</th>
            {moments.map(({ key }, m) => (
              <td key={key}>
                {tell(line, m)
                  .map(({ label: name, text }) => (text ? `${name} ${text}` : name))
                  .join(', ')}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
})

/** Who was first, second and third, from one moment to the next. */
export function BumpChart({
  label,
  moments,
  rows,
  leastFirst = false,
  top,
  format,
  formatX,
  height: wanted,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no place',
  labels,
  ...rest
}: BumpChartProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const [body, room] = useWidth<HTMLDivElement>()
  const [plot, width] = useWidth<HTMLDivElement>()
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])

  const fits = width === 0 ? MOST : momentsFor(width)
  // Another width reads the rows again only when that changes how much is drawn.
  const most = moments.length > fits ? fits : MOST
  const model = useMemo(
    () => readPlaces(moments, rows, { leastFirst, top, most, locale }),
    [moments, rows, leastFirst, top, most, locale],
  )
  const later = useLater(model, 300)
  const { lines, names, first, last } = model
  const count = names.values.length
  const slots = last - first + 1
  const height = wanted ?? Math.min(TALLEST, Math.max(120, slots * EACH))
  const toY = useMemo(() => (slot: number) => (slot - first + 0.5) / slots, [first, slots])

  const climbs = useMemo(() => {
    const looks = looksOf(lines)
    return lines.map(({ key, color, spots }, i): Climb => {
      const look = looks[i] ?? null
      return {
        key,
        ys: spots.map(({ slot }) => (slot === null ? null : toY(slot))),
        style: look === null ? null : styleOf(look, color),
      }
    })
  }, [lines, toY])

  const keys = useMemo(
    () => lines.flatMap(({ key }) => names.keys.map((moment) => JSON.stringify([key, moment]))),
    [lines, names],
  )
  const [index, setPicked] = usePicked(keys)
  const row = index === null ? null : Math.floor(index / count)
  const moment = index === null ? 0 : index % count
  const picked = row === null ? undefined : lines[row]

  const number = useMemo(() => writer(locale), [locale])
  const read = format ?? number
  const nameOf = (value: ChartX | undefined) =>
    value === undefined ? '' : (formatX ?? names.formatX)(value)
  const tell = useMemo(
    (): Tell => (line, m) => {
      const { place, shared, value } = line.spots[m] ?? { place: null }
      if (place === null) return [{ key: 'missing', label: missingText, text: '' }]
      const before = line.spots[m - 1]?.place ?? place
      const moved = before - place
      const text = [
        number(place),
        ...(shared ? [words.shared] : []),
        ...(moved > 0 ? [words.up(number(moved))] : []),
        ...(moved < 0 ? [words.down(number(-moved))] : []),
      ].join(', ')
      return [
        { key: 'place', label: words.place, text },
        ...(value === null || value === undefined
          ? []
          : [{ key: 'value', label: words.value, text: read(value) }]),
      ]
    },
    [number, read, words, missingText],
  )

  /** To the same moment of another line, or to another moment of the same one. */
  const go = (line: number, to: number) =>
    setPicked(
      Math.min(lines.length - 1, Math.max(0, line)) * count + Math.min(count - 1, Math.max(0, to)),
    )
  const find = (x: number, y: number, box: DOMRect) => {
    const at = count > 1 ? x / box.width : 0.5
    let least = Number.POSITIVE_INFINITY
    let found: number | null = null
    climbs.forEach(({ ys }, i) => {
      const line = heightAt(ys, at)
      if (line === null) return
      const far = Math.abs(line * box.height - y)
      if (far >= least) return
      least = far
      found = i
    })
    if (found === null) return null
    const m = Math.min(count - 1, Math.max(0, Math.round(at * (count - 1))))
    return found * count + m
  }

  const both = room >= ROOM_FOR_BOTH
  const isAt = ({ spots }: BumpLine, end: 0 | -1) => (spots.at(end)?.slot ?? null) !== null
  const unnamed = lines.filter((line) => !isAt(line, -1) && !(both && isAt(line, 0)))
  const ticks = ticksOf(model, height)
  const ticksX = useMemo(() => {
    // The first and the last one stand inside the plot, and what is in their way then goes.
    const all = xTicks(names, 'bar', width, formatX)
    const wide = (text: string) => text.length * CHARACTER
    const [start, end] = [all.find(({ at }) => at === 0), all.find(({ at }) => at === 1)]
    const from = start ? wide(start.label) : 0
    const to = end ? width - wide(end.label) : width
    return all.filter(({ at, label: text }) => {
      const half = wide(text) / 2 + CHARACTER
      return at === 0 || at === 1 || (at * width - half >= from && at * width + half <= to)
    })
  }, [names, width, formatX])
  const under = width < NARROW
  const x = names.places[moment] ?? 0
  const late = x > 0.5
  const spot = picked?.spots[moment]
  const dot = spot?.slot ?? null
  const y = dot === null ? 0 : toY(dot)
  const tone = row === null ? undefined : climbs[row]?.style?.color

  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={model.empty}
      height={height}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <div ref={body} className="dz-bump-body">
        <div className="dz-bump-side" aria-hidden="true" style={{ height }}>
          <span className="dz-bump-ticks">
            {ticks.map((tick) => (
              <span key={tick} style={{ top: percent(toY(tick)) }}>
                {number(tick)}
              </span>
            ))}
          </span>
          {both ? (
            <span className="dz-bump-names">
              <Names
                lines={lines}
                at="start"
                toY={toY}
                height={height}
                picked={picked?.key ?? null}
              />
            </span>
          ) : null}
        </div>
        <div ref={plot} className="dz-bump-plot" style={{ height }}>
          {names.keys.map((key, i) => (
            <span
              key={key}
              className="dz-bump-rule"
              style={{ left: percent(names.places[i] ?? 0) }}
            />
          ))}
          <Drawing climbs={climbs} between={1 / slots} picked={picked?.key ?? null} />
          {live && count > 0 ? (
            <Reader
              labelledBy={id}
              count={keys.length}
              index={index}
              onRead={setPicked}
              // The last moment of the first line, which is who leads now.
              first={count - 1}
              textOf={(i) => {
                const line = lines[Math.floor(i / count)]
                if (!line) return ''
                const told = tell(line, i % count).map(({ label: name, text }) =>
                  text ? `${name} ${text}` : name,
                )
                return `${line.label}, ${nameOf(names.values[i % count])}: ${told.join(', ')}`
              }}
              find={find}
              onKey={({ key }) => {
                const line = row ?? 0
                const at = index === null ? count - 1 : moment
                const next = {
                  ArrowUp: [line - 1, at],
                  ArrowDown: [line + 1, at],
                  ArrowLeft: [line, at - 1],
                  ArrowRight: [line, at + 1],
                  Home: [line, 0],
                  End: [line, count - 1],
                }[key]
                if (!next) return false
                go(next[0] ?? 0, next[1] ?? 0)
                return true
              }}
            >
              {picked ? (
                <span aria-hidden="true">
                  {dot === null ? null : (
                    <span
                      className="dz-bump-node"
                      style={{
                        left: percent(x),
                        top: percent(y),
                        background: tone ? cssColor(tone) : undefined,
                      }}
                    />
                  )}
                  <Readout
                    className={under ? 'dz-bump-readout dz-bump-under' : 'dz-bump-readout'}
                    title={`${picked.label}, ${nameOf(names.values[moment])}`}
                    rows={tell(picked, moment)}
                    side={late ? 'end' : 'start'}
                    distance={under ? '0px' : percent(late ? 1 - x : x)}
                    style={
                      under
                        ? { top: '100%' }
                        : y > 0.5
                          ? { bottom: percent(1 - y) }
                          : { top: percent(y) }
                    }
                  />
                </span>
              ) : null}
            </Reader>
          ) : null}
        </div>
        <div className="dz-bump-names" aria-hidden="true" style={{ height }}>
          <Names lines={lines} at="end" toY={toY} height={height} picked={picked?.key ?? null} />
        </div>
        <div className="dz-bump-foot" aria-hidden="true">
          {ticksX.map(({ key, at, label: text }) => (
            <span
              key={key}
              data-edge={at === 0 ? 'start' : at === 1 ? 'end' : undefined}
              style={{ left: percent(at) }}
            >
              {text}
            </span>
          ))}
        </div>
      </div>
      {unnamed.length > 0 && room > 0 ? (
        <p className="dz-bump-note">
          {words.gone(
            unnamed
              .slice(0, MANY)
              .map(({ label: name }) => name)
              .concat(unnamed.length > MANY ? [`+${number(unnamed.length - MANY)}`] : [])
              .join(', '),
          )}
        </p>
      ) : null}
      {model.below > 0 ? <p className="dz-bump-note">{words.below(number(model.below))}</p> : null}
      {model.earlier > 0 ? (
        <p className="dz-bump-note">{words.earlier(number(model.earlier))}</p>
      ) : null}
      <PlotData>
        {later && !later.empty ? (
          <Data
            lines={later.lines}
            label={label}
            words={words}
            moments={later.names.values.map((value, i) => ({
              key: later.names.keys[i] ?? String(i),
              name: (formatX ?? later.names.formatX)(value),
            }))}
            tell={tell}
          />
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
