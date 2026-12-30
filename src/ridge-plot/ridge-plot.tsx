import {
  type ComponentPropsWithoutRef,
  memo,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { decimals, numberTicks } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { usePicked } from '../plot/picked'
import { shareWriter, shortWriter, writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import {
  footOf,
  type Ridge,
  type RidgeModel,
  type RidgePlotCurve,
  type RidgePlotValues,
  type Room,
  readRidges,
  roomFor,
  rowAt,
} from './curves'
import { PAD, Ridges, type RidgesFrame } from './ridges'
import './ridge-plot.css'

export interface RidgePlotLabels {
  /** Said with the place where a row is highest. */
  peak: string
  median: string
  /** Names how many values there are. */
  count: string
  /** Names the height of a curve. */
  value: string
  /** Names the share of the values that lies in a stretch of the axis. */
  share: string
  /** Heading of the names in the table for assistive technology. */
  name: string
  range: (from: string, to: string) => string
}

export interface RidgePlotProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is measured, and in what. */
  label: ReactNode
  /**
   * One curve each, the first at the back. Give each its `curve`, as heights at the same places, or
   * all its single `values`. Those become a curve by putting a bell on every value and adding all
   * bells up, so that it is high where many are. All rows share one scale. The first 100 are drawn.
   */
  rows: readonly RidgePlotCurve[] | readonly RidgePlotValues[]
  /**
   * The two ends of the axis. The heights of a curve lie evenly between them: they are counted from
   * 0 when left out. For single values it is chosen so that all of them are seen.
   */
  range?: readonly [from: number, to: number] | undefined
  /**
   * Width of the bell on a single value, in the unit of the axis. Wider is smoother. Left out, it
   * follows from the number of values and how far apart they are, by Silverman's rule.
   */
  bandwidth?: number | undefined
  /** How many rows the highest curve reaches up. With 1 none hides another. */
  overlap?: number | undefined
  /** Writes a place on the axis. */
  format?: ((value: number) => string) | undefined
  /** Writes the height of a curve. */
  formatValue?: ((value: number) => string) | undefined
  /** Height of the plot in pixels. Chosen by the number of rows when left out. */
  height?: number | undefined
  /** The colour of the dots: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said where a row has no number. */
  missingText?: string | undefined
  /** Under the picture, when there are more rows than are drawn. */
  hiddenText?: ((count: string) => string) | undefined
  labels?: Partial<RidgePlotLabels> | undefined
}

const LABELS: RidgePlotLabels = {
  peak: 'most at',
  median: 'median',
  count: 'values',
  value: 'value',
  share: 'share',
  name: 'Name',
  range: (from, to) => `${from} to ${to}`,
}
/** From one row to the next, in pixels, and the least height of all. */
const EACH = 24
const LOWEST = 140
/** Names closer than this would touch, so some of them go. In pixels. */
const NAME = 17
/** Width of a character on the axis, in pixels. Generous, so that they never touch. */
const CHARACTER = 8
/** Under this width, in pixels, the numbers have no room beside the place that is read. */
const NARROW = 480
/** The table has so many places along the axis at the most. */
const COLUMNS = 25
const percent = (share: number) => `${(share * 100).toFixed(3)}%`

type Spot = { row: number; at: number | null } | null

interface DrawingProps {
  frame: RidgesFrame
  picked: Spot
  /** Where the pointer is, in pixels from the corner of the plot. */
  pointer: readonly [number, number] | null
}

/** Of its own, because it is not there while there is nothing to show. */
function Drawing({ frame, picked, pointer }: DrawingProps) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const ridges = useRef<Ridges | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    const box = canvas.current?.parentElement
    if (!canvas.current || !box) return
    const made = new Ridges(canvas.current, box, first.current)
    ridges.current = made
    return () => {
      made.destroy()
      ridges.current = null
    }
  }, [])
  useEffect(() => ridges.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => ridges.current?.update(frame), [frame])
  useEffect(() => ridges.current?.pick(picked), [picked])
  useEffect(() => ridges.current?.point(pointer), [pointer])
  return (
    <span className="dz-ridge-canvas" style={{ inset: -PAD }} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

/** What is said of a whole row, or of one stop along it. */
type Tell = (row: Ridge, stop: number | null) => { title: string; rows: ReadoutRow[] }

interface PlotProps {
  id: string
  model: RidgeModel
  room: Room
  color: Tone
  /** The numbers stand under the picture, which they would hide on a narrow page. */
  under: boolean
  tell: Tell
}

/** The names and the picture. They know what is read, which the rest of the chart does not need. */
function Plot({ id, model, room, color, under, tell }: PlotProps) {
  const live = useLive()
  const { rows, stops } = model
  const [pointer, setPointer] = useState<readonly [number, number] | null>(null)
  const frame = useMemo((): RidgesFrame => ({ rows, room, color }), [rows, room, color])

  /** A row, and after it every stop along it. */
  const each = stops.length + 1
  const keys = useMemo(
    () => rows.flatMap(({ key }) => Array.from({ length: each }, (_, i) => `${i} ${key}`)),
    [rows, each],
  )
  const [index, setPicked] = usePicked(keys)
  const row = index === null ? null : Math.floor(index / each)
  const stop = index === null || index % each === 0 ? null : (index % each) - 1
  const picked = useMemo(
    (): Spot =>
      row === null ? null : { row, at: stop === null ? null : (stops[stop]?.at ?? null) },
    [row, stop, stops],
  )
  const one = row === null ? undefined : rows[row]
  const told = one && tell(one, stop)

  const go = (to: number, along: number) =>
    setPicked(
      Math.min(rows.length - 1, Math.max(0, to)) * each + Math.min(each - 1, Math.max(0, along)),
    )
  const move = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    setPointer([event.clientX - box.left, event.clientY - box.top])
  }
  const every = Math.max(1, Math.ceil(NAME / Math.max(1, room.apart)))
  const x = picked?.at ?? 0
  const late = x > 0.5
  const foot = footOf(row ?? 0, rows.length, room)
  return (
    <>
      <div className="dz-ridge-names" aria-hidden="true" style={{ height: room.height }}>
        {rows.map(({ key, label }, i) =>
          i % every === 0 || i === row ? (
            <span
              key={key}
              className="dz-ridge-name"
              data-picked={i === row || undefined}
              data-back={(row !== null && i !== row) || undefined}
              style={{
                top: footOf(i, rows.length, room),
                // One that is read takes the place of those beside it.
                visibility:
                  row !== null && i !== row && Math.abs(i - row) < every && row % every !== 0
                    ? 'hidden'
                    : undefined,
              }}
              title={label}
            >
              {label}
            </span>
          ) : null,
        )}
      </div>
      <div
        className="dz-ridge-plot"
        style={{ height: room.height }}
        onPointerMove={move}
        onPointerLeave={() => setPointer(null)}
      >
        <Drawing frame={frame} picked={picked} pointer={pointer} />
        {live ? (
          <Reader
            labelledBy={id}
            count={keys.length}
            index={index}
            onRead={setPicked}
            textOf={(i) => {
              const ridge = rows[Math.floor(i / each)]
              if (!ridge) return ''
              const { title, rows: said } = tell(ridge, i % each === 0 ? null : (i % each) - 1)
              return `${title}: ${said.map(({ label, text }) => (text ? `${label} ${text}` : label)).join(', ')}`
            }}
            find={(px, py, box) => {
              const at = px / box.width
              const nearest = stops.reduce(
                (so, { at: place }, i) =>
                  Math.abs(place - at) < Math.abs((stops[so]?.at ?? 2) - at) ? i : so,
                0,
              )
              return rowAt(rows, room, at, (py / box.height) * room.height) * each + nearest + 1
            }}
            onKey={({ key }) => {
              const [to, along] = [row ?? 0, stop === null ? 0 : stop + 1]
              const next = {
                ArrowUp: [to - 1, along],
                ArrowDown: [to + 1, along],
                ArrowLeft: [to, along - 1],
                ArrowRight: [to, along + 1],
                Home: [to, 0],
                End: [to, each - 1],
              }[key]
              if (!next) return false
              go(next[0] ?? 0, next[1] ?? 0)
              return true
            }}
          >
            {told ? (
              <Readout
                className={under ? 'dz-ridge-readout dz-ridge-under' : 'dz-ridge-readout'}
                title={told.title}
                rows={told.rows}
                side={late ? 'end' : 'start'}
                distance={under ? '0px' : percent(late ? 1 - x : x)}
                style={
                  under
                    ? { top: '100%' }
                    : foot > room.height / 2
                      ? { bottom: room.height - foot + room.rise }
                      : { top: foot }
                }
              />
            ) : null}
          </Reader>
        ) : null}
      </div>
    </>
  )
}

interface DataProps {
  model: RidgeModel
  label: ReactNode
  words: RidgePlotLabels
  missingText: string
  nameOf: (stop: number) => string
  write: (value: number) => string
  read: (value: number) => string
}

const Data = memo(function Data(props: DataProps) {
  const { model, label, words, missingText, nameOf, write, read } = props
  const every = Math.ceil(model.stops.length / COLUMNS)
  const places = model.stops.flatMap((_, i) => (i % every === 0 ? [{ i, name: nameOf(i) }] : []))
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{words.name}</th>
          <th scope="col">{words.peak}</th>
          {places.map(({ i, name }) => (
            <th key={i} scope="col">
              {name}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {model.rows.map(({ key, label: name, peak, reads }) => (
          <tr key={key}>
            <th scope="row">{name}</th>
            <td>{peak === null ? missingText : write(peak)}</td>
            {places.map(({ i }) => {
              const value = reads[i] ?? null
              return <td key={i}>{value === null ? missingText : read(value)}</td>
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
})

/** Many curves one behind the other, to see how something is spread and how that changes. */
export function RidgePlot({
  label,
  rows,
  range,
  bandwidth,
  overlap = 2.6,
  format,
  formatValue,
  height: wanted,
  color = 'accent',
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  hiddenText = (count) => `${count} more are not drawn.`,
  labels,
  ...rest
}: RidgePlotProps) {
  const id = useId()
  const locale = useLocale()
  const [body, width] = useWidth<HTMLDivElement>()
  const [foot, across] = useWidth<HTMLDivElement>()
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])

  const [from, to] = range ?? []
  const model = useMemo(
    () =>
      readRidges(rows, from === undefined || to === undefined ? undefined : [from, to], bandwidth),
    [rows, from, to, bandwidth],
  )
  const later = useLater(model, 300)
  const { low, high, stops, shares } = model
  const count = model.rows.length
  const height = Math.max(40, wanted ?? Math.max(LOWEST, (count - 1 + overlap) * EACH))
  const room = useMemo(() => roomFor(count, overlap, height), [count, overlap, height])

  const ticks = numberTicks(low, high, Math.max(2, across / 90))
  const digits = decimals(ticks)
  const write = useMemo(() => format ?? writer(locale, digits + 1), [format, locale, digits])
  const axis = format ?? shortWriter(locale, digits)
  const read = useMemo(
    () => (shares ? shareWriter(locale) : (formatValue ?? writer(locale))),
    [shares, formatValue, locale],
  )
  const whole = useMemo(() => writer(locale, 0), [locale])
  const nameOf = useMemo(
    () => (i: number) => {
      const stop = stops[i]
      if (!stop) return ''
      return stop.from === stop.to
        ? write(stop.from)
        : words.range(write(stop.from), write(stop.to))
    },
    [stops, write, words],
  )
  const tell = useMemo(
    (): Tell =>
      ({ label: name, peak, median, count: many, reads }, stop) => {
        const none = [{ key: 'missing', label: missingText, text: '' }]
        if (stop !== null) {
          const value = reads[stop] ?? null
          return {
            title: `${name}, ${nameOf(stop)}`,
            rows:
              value === null
                ? none
                : [{ key: 'value', label: shares ? words.share : words.value, text: read(value) }],
          }
        }
        if (peak === null && !many) return { title: name, rows: none }
        return {
          title: name,
          rows: [
            ...(peak === null ? [] : [{ key: 'peak', label: words.peak, text: write(peak) }]),
            ...(median === null
              ? []
              : [{ key: 'median', label: words.median, text: write(median) }]),
            ...(many === null ? [] : [{ key: 'count', label: words.count, text: whole(many) }]),
          ],
        }
      },
    [missingText, nameOf, shares, words, read, write, whole],
  )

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
      <div ref={body} className="dz-ridge-body">
        <Plot id={id} model={model} room={room} color={color} under={width < NARROW} tell={tell} />
        <div ref={foot} className="dz-ridge-foot" aria-hidden="true">
          {across > 0
            ? ticks.map((tick) => {
                const at = high > low ? (tick - low) / (high - low) : 0
                const text = axis(tick)
                // One that would stick out of the page is left out.
                return at * across + (text.length * CHARACTER) / 2 >
                  across + 2 * CHARACTER ? null : (
                  <span key={tick} style={{ left: percent(at) }}>
                    {text}
                  </span>
                )
              })
            : null}
        </div>
      </div>
      {model.hidden > 0 ? <p className="dz-ridge-note">{hiddenText(whole(model.hidden))}</p> : null}
      <PlotData>
        {later && !later.empty ? (
          <Data
            model={later}
            label={label}
            words={words}
            missingText={missingText}
            nameOf={nameOf}
            write={write}
            read={read}
          />
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
