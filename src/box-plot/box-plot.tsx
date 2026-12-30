import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  memo,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
} from 'react'
import { decimals } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { usePicked } from '../plot/picked'
import { shortWriter, writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import {
  type Box,
  type BoxModel,
  type BoxPlotGroup,
  type BoxRow,
  type Dots,
  dotsFor,
  groupsFor,
  MOST,
  readBoxes,
} from './boxes'
import { PAD, type Whisker, Whiskers, type WhiskersFrame } from './whiskers'
import './box-plot.css'

export interface BoxPlotLabels {
  median: string
  /** The box: from a quarter of the values to three quarters. */
  middle: string
  whiskers: string
  outliers: string
  /** Names how many values there are. */
  count: string
  /** Heading of the names in the table for assistive technology. */
  group: string
  range: (from: string, to: string) => string
  /** How many outliers a group has, and where. */
  outliersAt: (count: string, where: string) => string
  /** Under the picture. A dot stands for `each` outliers at most. */
  outliersDrawn: (count: string, each: number) => string
  /** Under the picture, when `outliers` is false. */
  outliersLeft: (count: string) => string
}

export interface BoxPlotProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is measured, and in what. */
  label: ReactNode
  /**
   * One box each, from all `values` of a group or from a summary that you have already. From values,
   * a whisker ends at the last one within 1.5 times the length of the box, and what lies beyond is
   * an outlier. The first 200 are drawn at most, and fewer where they would be too thin to read.
   */
  groups: readonly BoxPlotGroup[]
  /** Boxes that lie down, with room for long names. */
  horizontal?: boolean | undefined
  /**
   * Draws the values beyond the whiskers. Without them the boxes have more room, and how many there
   * are is still said.
   */
  outliers?: boolean | undefined
  /** Writes a value, on the axis and in the box beside a group. */
  format?: ((value: number) => string) | undefined
  /** Height of the plot in pixels. Boxes that lie down take what they need when left out. */
  height?: number | undefined
  /** The colour of the boxes: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a group without a number in it. */
  missingText?: string | undefined
  /** Under the picture, when there are more groups than are drawn. */
  hiddenText?: ((count: string) => string) | undefined
  labels?: Partial<BoxPlotLabels> | undefined
}

const LABELS: BoxPlotLabels = {
  median: 'median',
  middle: 'middle half',
  whiskers: 'whiskers',
  outliers: 'outliers',
  count: 'values',
  group: 'Group',
  range: (from, to) => `${from} to ${to}`,
  outliersAt: (count, where) => `${count}, ${where}`,
  outliersDrawn: (count, each) =>
    `${count === '1' ? '1 outlier' : `${count} outliers`}${each > 1 ? `. A dot is up to ${each} of them.` : ''}`,
  outliersLeft: (count) => `${count === '1' ? '1 outlier is' : `${count} outliers are`} not drawn.`,
}

/** Width of a character in the names, in pixels. Generous, so that they never touch. */
const CHARACTER = 8
/** Share of its room that a box takes, and the most it takes in pixels. The same as in the CSS. */
const SHARE = 0.6
const THICKEST = 64
/** Height of a box that lies down, with the room around it. */
const EACH = 48
/** Under this width, in pixels, the numbers of a group have no room beside it. */
const NARROW = 480
const percent = (share: number) => `${(share * 100).toFixed(3)}%`
/** A line of no length with a round end is a dot. */
const dot = (x: number, y: number) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`

/** Of its own, because it is not there while there is nothing to show. */
function Drawing({ frame }: { frame: WhiskersFrame }) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const whiskers = useRef<Whiskers | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!canvas.current) return
    const made = new Whiskers(canvas.current, first.current)
    whiskers.current = made
    return () => {
      made.destroy()
      whiskers.current = null
    }
  }, [])
  useEffect(() => whiskers.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => whiskers.current?.update(frame), [frame])
  return (
    <span className="dz-boxes-wires" style={{ inset: -PAD }} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

interface BoxesProps {
  model: BoxModel
  horizontal: boolean
  dots: Dots | null
  /** Pixels of the axis of values. */
  length: number
}

const Boxes = memo(function Boxes({ model, horizontal, dots, length }: BoxesProps) {
  const { rows, place } = model
  const band = 1 / rows.length
  const along = (value: number): CSSProperties =>
    horizontal ? { insetInlineStart: percent(place(value)) } : { bottom: percent(place(value)) }
  return rows.map(({ key, box }, i) => {
    if (!box) return null
    const size = percent(place(box.q3) - place(box.q1))
    const far = dots?.groups[i] ?? []
    return (
      <div
        key={key}
        className="dz-boxes-group"
        style={
          horizontal
            ? { top: percent(i * band), height: percent(band) }
            : { left: percent(i * band), width: percent(band) }
        }
      >
        <div className="dz-boxes-middle">
          <span className="dz-boxes-end" style={along(box.low)} />
          <span className="dz-boxes-end" style={along(box.high)} />
          <span
            className="dz-boxes-box"
            style={{ ...along(box.q1), ...(horizontal ? { width: size } : { height: size }) }}
          >
            <span className="dz-fill" />
          </span>
          <span className="dz-boxes-median" style={along(box.median)} />
          {far.length > 0 ? (
            <svg className="dz-boxes-far" aria-hidden="true">
              <path
                d={far
                  .map(([at, aside]) => (horizontal ? dot(at, aside) : dot(aside, length - at)))
                  .join('')}
              />
            </svg>
          ) : null}
        </div>
      </div>
    )
  })
})

type Tell = (box: Box | null) => ReadoutRow[]

interface PointsProps {
  id: string
  rows: readonly BoxRow[]
  horizontal: boolean
  /** Its numbers stand under the picture, which they would hide on a narrow page. */
  under: boolean
  tell: Tell
}

/** Reads one group. It has its own state, so that pointing does not render the boxes again. */
function Points({ id, rows, horizontal, under, tell }: PointsProps) {
  const keys = useMemo(() => rows.map(({ key }) => key), [rows])
  const [index, setPicked] = usePicked(keys)
  const last = rows.length - 1
  const band = 1 / Math.max(1, rows.length)
  const at = (index ?? 0) * band
  const late = at + band / 2 > 0.5
  const row = index === null ? undefined : rows[index]
  return (
    <Reader
      labelledBy={id}
      count={rows.length}
      index={index}
      onRead={setPicked}
      textOf={(i) => {
        const one = rows[i]
        if (!one) return ''
        const told = tell(one.box).map(({ label, text }) => (text ? `${label} ${text}` : label))
        return `${one.label}: ${told.join(', ')}`
      }}
      find={(x, y, box) => {
        const share = horizontal ? y / box.height : x / box.width
        return Math.min(last, Math.max(0, Math.floor(share * rows.length)))
      }}
      // The input would go up with the arrow that points down, where the first group is on top.
      onKey={({ key }) => {
        const step = horizontal ? { ArrowUp: -1, ArrowDown: 1 }[key] : undefined
        if (step === undefined) return false
        setPicked(Math.min(last, Math.max(0, (index ?? 0) + step)))
        return true
      }}
    >
      {row ? (
        <span aria-hidden="true">
          <span
            className="dz-boxes-band"
            style={
              horizontal
                ? { insetInline: 0, top: percent(at), height: percent(band) }
                : { insetBlock: 0, left: percent(at), width: percent(band) }
            }
          />
          <Readout
            className={under ? 'dz-boxes-readout dz-boxes-under' : 'dz-boxes-readout'}
            title={row.label}
            rows={tell(row.box)}
            side={horizontal || late ? 'end' : 'start'}
            distance={horizontal || under ? '0px' : percent(late ? 1 - at : at + band)}
            style={
              !horizontal
                ? { top: under ? '100%' : 0 }
                : late
                  ? { bottom: percent(1 - at) }
                  : { top: percent(at + band) }
            }
          />
        </span>
      ) : null}
    </Reader>
  )
}

interface DataProps {
  rows: readonly BoxRow[]
  label: ReactNode
  words: BoxPlotLabels
  tell: Tell
}

const Data = memo(function Data({ rows, label, words, tell }: DataProps) {
  const columns = ['median', 'middle', 'whiskers', 'outliers', 'count'] as const
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{words.group}</th>
          {columns.map((key) => (
            <th key={key} scope="col">
              {words[key]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => {
          const told = tell(row.box)
          const texts = new Map(told.map(({ key, text }) => [key, text]))
          return (
            <tr key={row.key}>
              <th scope="row">{row.label}</th>
              {row.box ? (
                columns.map((key) => <td key={key}>{texts.get(key)}</td>)
              ) : (
                <td colSpan={columns.length}>{told[0]?.label}</td>
              )}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
})

/** Groups of values compared by how they spread: the middle half, the median, and what is far out. */
export function BoxPlot({
  label,
  groups,
  horizontal = false,
  outliers = true,
  format,
  height: wanted,
  color,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  hiddenText = (count) => `${count} more are not drawn.`,
  labels,
  style,
  ...rest
}: BoxPlotProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const [plot, width] = useWidth<HTMLDivElement>()
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])

  const fits = horizontal || width === 0 ? MOST : groupsFor(width)
  // Another width reads the values again only when that changes how much is drawn.
  const most = groups.length > fits ? fits : MOST
  const model = useMemo(() => readBoxes(groups, most, outliers), [groups, most, outliers])
  const later = useLater(model, 300)
  const { rows, ticks, place } = model
  const count = rows.length
  const height = wanted ?? (horizontal && count > 0 ? count * EACH : 240)

  const write = useMemo(
    () => format ?? writer(locale, decimals(ticks) + 2),
    [format, locale, ticks],
  )
  const axis = format ?? shortWriter(locale, decimals(ticks))
  const whole = useMemo(() => writer(locale, 0), [locale])
  const tell = useMemo(
    (): Tell => (box) => {
      if (!box) return [{ key: 'missing', label: missingText, text: '' }]
      const from = box.outliers[0]
      const to = box.outliers.at(-1)
      const range = (a: number, b: number) => (a === b ? write(a) : words.range(write(a), write(b)))
      const far = whole(box.outliers.length)
      return [
        { key: 'median', label: words.median, text: write(box.median) },
        { key: 'middle', label: words.middle, text: range(box.q1, box.q3) },
        { key: 'whiskers', label: words.whiskers, text: range(box.low, box.high) },
        {
          key: 'outliers',
          label: words.outliers,
          text:
            from === undefined || to === undefined ? far : words.outliersAt(far, range(from, to)),
        },
        ...(box.count === null
          ? []
          : [{ key: 'count', label: words.count, text: whole(box.count) }]),
      ]
    },
    [write, whole, words, missingText],
  )

  const length = horizontal ? width : height
  const room = Math.min(THICKEST, ((horizontal ? height : width) / Math.max(1, count)) * SHARE)
  const dots = useMemo(
    () => (outliers && width > 0 ? dotsFor(model, length, room) : null),
    [model, outliers, width, length, room],
  )
  const frame = useMemo(
    (): WhiskersFrame => ({
      across: horizontal,
      color,
      whiskers: model.rows.flatMap(({ key, box }, i): Whisker[] => {
        if (!box) return []
        const at = (i + 0.5) / model.rows.length
        const line = (name: string, from: number, to: number) =>
          from === to
            ? []
            : [{ key: `${name} ${key}`, at, from: model.place(from), to: model.place(to) }]
        return [...line('low', box.q1, box.low), ...line('high', box.q3, box.high)]
      }),
    }),
    [model, horizontal, color],
  )

  // Names under the boxes must not touch, so some go when there is no room.
  const longest = rows.reduce((so, { label: name }) => Math.max(so, name.length), 0)
  const every = Math.max(1, Math.ceil(((longest * CHARACTER + 12) * count) / Math.max(1, width)))
  const widest = ticks.reduce((so, tick) => Math.max(so, axis(tick).length), 0)
  const crowded = horizontal && width > 0 && ticks.length * (widest * CHARACTER + 10) > width
  const at = (value: number): CSSProperties =>
    horizontal ? { insetInlineStart: percent(place(value)) } : { bottom: percent(place(value)) }

  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      style={color ? ({ '--dz-boxes-tone': cssColor(color), ...style } as CSSProperties) : style}
      empty={model.empty}
      height={height}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <div className="dz-boxes-body" data-across={horizontal || undefined}>
        <div className="dz-boxes-side" aria-hidden="true" style={{ height }}>
          {horizontal
            ? rows.map((row) => (
                <span key={row.key} className="dz-boxes-name" title={row.label}>
                  <span>{row.label}</span>
                </span>
              ))
            : ticks.map((tick) => (
                <span key={tick} className="dz-boxes-tick" style={at(tick)}>
                  {axis(tick)}
                </span>
              ))}
        </div>
        <div ref={plot} className="dz-boxes-plot" style={{ height }}>
          {ticks.map((tick) => (
            <div key={tick} className="dz-boxes-rule" style={at(tick)} />
          ))}
          <Drawing frame={frame} />
          <Boxes model={model} horizontal={horizontal} dots={dots} length={length} />
          {live ? (
            <Points
              id={id}
              rows={rows}
              horizontal={horizontal}
              under={!horizontal && width < NARROW}
              tell={tell}
            />
          ) : null}
        </div>
        <div className="dz-boxes-foot" aria-hidden="true">
          {horizontal
            ? ticks.map((tick, i) =>
                crowded && i % 2 === 1 ? null : (
                  <span key={tick} style={at(tick)}>
                    {axis(tick)}
                  </span>
                ),
              )
            : width === 0
              ? null
              : rows.map(({ key, label: name }, i) =>
                  i % every === 0 ? (
                    <span
                      key={key}
                      style={{ left: percent((i + 0.5) / count), maxWidth: percent(every / count) }}
                    >
                      {name}
                    </span>
                  ) : null,
                )}
        </div>
      </div>
      {model.outliers > 0 ? (
        <p className="dz-boxes-note">
          {outliers
            ? words.outliersDrawn(whole(model.outliers), dots?.each ?? 1)
            : words.outliersLeft(whole(model.outliers))}
        </p>
      ) : null}
      {model.hidden > 0 ? <p className="dz-boxes-note">{hiddenText(whole(model.hidden))}</p> : null}
      <PlotData>
        {later && !later.empty ? (
          <Data rows={later.rows} label={label} words={words} tell={tell} />
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
