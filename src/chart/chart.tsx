import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useRef,
} from 'react'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import { Inspector } from './inspector'
import { colorOf, markOf, SIGNAL_LABELS, styleOf, toneOf } from './marks'
import {
  type ChartKind,
  type ChartModel,
  type ChartSeries,
  type ChartThreshold,
  readChart,
  xTicks,
} from './model'
import type { PlotFrame, PlotLine } from './plot'
import { type ChartX, spread } from './scale'
import { useLater, usePlot, useWidth } from './use-plot'
import './chart.css'

export interface ChartProps<Row extends object>
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is measured, and in what. */
  label: ReactNode
  /** One object for each point along the bottom. */
  data: readonly Row[]
  /**
   * The field along x: numbers, dates, or text for categories. Turn date strings into `Date`
   * first, or they are categories and lie evenly spaced.
   */
  x: Extract<keyof NoInfer<Row>, string>
  /**
   * One line, bar or area each. A value that is not a finite number is missing, and leaves a gap.
   * Up to 5 can be told apart.
   */
  series: readonly (ChartSeries & { key: Extract<keyof NoInfer<Row>, string> })[]
  /** `bar` and `area` always start at zero. Bars suit up to about 100 values. */
  kind?: ChartKind | undefined
  /** Writes a value, on the axis and in the tooltip. */
  format?: ((value: number) => string) | undefined
  /** Writes a point along the bottom. */
  formatX?: ((value: ChartX) => string) | undefined
  /** Height of the plot in pixels, without the labels around it. */
  height?: number | undefined
  /** Lines across at a value, such as a limit. One that is not a finite number is left out. */
  thresholds?: readonly ChartThreshold[] | undefined
  /** Keeps what is shown. With nothing to show yet, the wires wait flat and then take shape. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a missing value. */
  missingText?: string | undefined
  /** Heading of the x column in the table for assistive technology. The field's name if left out. */
  xLabel?: string | undefined
  signalLabels?: Partial<Record<Signal, string>> | undefined
}

const PAD = 12
const LEAD_ROOM = 36
const WEIGHT = 1.5
/** Narrower than this, names go above the plot instead of beside it. */
const ROOM_FOR_ENDS = 520
/** Room that the name of a line needs, in pixels. */
const END_HEIGHT = 22
const BUSY = { strands: 1, every: 60 } as const
const OFF = { sag: 14, gap: 12 } as const

/** Where a line waits for its data, as a share of the height. */
const flat = (index: number, count: number) => (index + 1) / (count + 1)

const Bars = memo(function Bars({ model, height }: { model: ChartModel; height: number }) {
  const zero = model.toY(Math.min(model.y.max, Math.max(model.y.min, 0))) * height
  const each = (model.band * 0.76) / model.columns.length
  return model.columns.map(({ series, points }, k) =>
    points.map((point, i) => {
      if (!point) return null
      const y = point[1] * height
      return (
        <div
          key={`${series.key} ${model.keys[i]}`}
          className="dz-chart-bar"
          data-below={y > zero || undefined}
          style={{
            left: `${(point[0] + each * (k - model.columns.length / 2)) * 100}%`,
            width: `${each * 100}%`,
            top: Math.min(y, zero),
            height: Math.abs(y - zero),
          }}
        >
          <div
            className="dz-chart-mark"
            data-mark={markOf(k)}
            data-signal={series.signal}
            style={toneOf(colorOf(k, series))}
          />
        </div>
      )
    }),
  )
})

const Data = memo(function Data(props: {
  model: ChartModel
  label: ReactNode
  xLabel: string
  format: (value: number) => string
  formatX: (value: ChartX) => string
  missingText: string
}) {
  const { model, label, xLabel, format, formatX, missingText } = props
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{xLabel}</th>
          {model.columns.map(({ series }) => (
            <th key={series.key} scope="col">
              {series.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {model.values.map((value, i) => (
          <tr key={model.keys[i]}>
            <th scope="row">{formatX(value)}</th>
            {model.columns.map(({ series, numbers }) => {
              const number = numbers[i] ?? null
              return <td key={series.key}>{number === null ? missingText : format(number)}</td>
            })}
          </tr>
        ))}
      </tbody>
    </table>
  )
})

/** Traffic does not fit in a swatch, but damage does. */
const swatchOf = (signal: Signal = 'idle'): Signal =>
  signal === 'strained' || signal === 'failed' || signal === 'down' ? signal : 'idle'

/** A short piece of a line, for the names above a plot. */
function Swatch(props: { index: number; signal: Signal; color: Tone | undefined }) {
  const { index, signal, color } = props
  const canvas = useRef<HTMLCanvasElement>(null)
  const frame = useMemo<PlotFrame>(
    () => ({
      domain: null,
      lines: [
        {
          id: 'swatch',
          xs: [0, 1],
          points: [
            [0, 0.5],
            [1, 0.5],
          ],
          signal,
          style: styleOf(index, color),
        },
      ],
    }),
    [index, signal, color],
  )
  usePlot(canvas, frame, { pad: 3, weight: WEIGHT })
  return (
    <span className="dz-chart-swatch dz-chart-lines" aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

export function Chart<Row extends object>({
  label,
  data,
  x,
  series,
  kind = 'line',
  format,
  formatX,
  height = 240,
  thresholds,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  xLabel = x,
  signalLabels,
  className,
  ...rest
}: ChartProps<Row>) {
  const caption = useId()
  const [root, width] = useWidth<HTMLElement>()
  const [plotBox, plotWidth] = useWidth<HTMLDivElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const areas = useRef(new Map<string, HTMLElement>())

  const locale = useLocale()
  const live = useLive()

  // These lists are usually written inline, so they are compared by what is in them.
  const seriesKey = JSON.stringify(series)
  const limits = thresholds?.filter(({ value }) => Number.isFinite(value)) ?? []
  const thresholdsKey = JSON.stringify(limits)
  const model = useMemo(
    () =>
      readChart(
        data,
        x,
        JSON.parse(seriesKey) as ChartSeries[],
        JSON.parse(thresholdsKey) as ChartThreshold[],
        kind,
        locale,
      ),
    [data, x, seriesKey, thresholdsKey, kind, locale],
  )
  // A thousand rows take a few frames to build, so the table waits until the lines have moved.
  const tableModel = useLater(model, 500)

  const waiting = loading && model.empty
  const bars = kind === 'bar'
  const count = model.columns.length
  const words = { ...SIGNAL_LABELS, ...signalLabels }
  const wordOf = (one: ChartSeries) =>
    one.signal && one.signal !== 'idle' ? words[one.signal] : undefined
  const ends =
    !bars && width >= ROOM_FOR_ENDS && count * END_HEIGHT <= height && (!model.empty || waiting)
  const leadRoom = ends ? LEAD_ROOM : 0
  const named = count > 1 || model.columns.some(({ series: one }) => wordOf(one))

  const labelYs = useMemo(() => {
    const wanted = model.columns.map(({ points }, i) => {
      const last = points.findLast((point) => point !== null)
      return (last?.[1] ?? flat(i, model.columns.length)) * height
    })
    return spread(wanted, END_HEIGHT, height)
  }, [model, height])

  const frame = useMemo((): PlotFrame => {
    if (waiting) {
      const lines = model.columns.map(({ series: one }, i): PlotLine => {
        const y = flat(i, model.columns.length)
        return {
          id: one.key,
          xs: [0, 1],
          points: [
            [0, y],
            [1, y],
          ],
          signal: 'busy',
          style: styleOf(i, one.color),
          lead: ends ? labelYs[i] : undefined,
          area: () => areas.current.get(one.key),
        }
      })
      return { domain: null, leadRoom, lines: bars ? [] : lines }
    }
    if (bars || model.empty) return { domain: null, lines: [] }
    return {
      domain: model.domain,
      leadRoom,
      floor: model.toY(Math.min(model.y.max, Math.max(model.y.min, 0))),
      lines: model.columns.map(
        ({ series: one, points }, i): PlotLine => ({
          id: one.key,
          xs: model.xs,
          points,
          signal: loading ? 'busy' : (one.signal ?? 'idle'),
          style: styleOf(i, one.color),
          lead: ends ? labelYs[i] : undefined,
          area: () => areas.current.get(one.key),
        }),
      ),
    }
  }, [model, waiting, loading, bars, ends, leadRoom, labelYs])

  const plot = usePlot(canvas, frame, { pad: PAD, weight: WEIGHT })
  const light = useCallback((at: number | null) => plot.current?.light(at), [plot])

  const ticksX = useMemo(
    () => xTicks(model, kind, plotWidth, formatX),
    [model, kind, plotWidth, formatX],
  )
  const readX = formatX ?? model.formatX
  const read = format ?? model.formatNumber

  const name = ({ series: one }: ChartModel['columns'][number]) => {
    const word = wordOf(one)
    return (
      <>
        <span className="dz-chart-name" title={one.label}>
          {one.label}
        </span>
        {word ? (
          <>
            <span className="dz-hidden">: </span>
            <span className="dz-chart-word" data-signal={one.signal}>
              {word}
            </span>
          </>
        ) : null}
      </>
    )
  }

  return (
    <figure
      {...rest}
      ref={root}
      className={className ? `dz-chart ${className}` : 'dz-chart'}
      aria-labelledby={caption}
      aria-busy={loading || undefined}
      data-ends={ends || undefined}
    >
      <figcaption id={caption}>{label}</figcaption>
      {named && !ends && (!model.empty || waiting) ? (
        <ul className="dz-chart-legend">
          {model.columns.map((column, i) => (
            <li key={column.series.key}>
              {bars ? (
                <span
                  className="dz-chart-mark dz-chart-swatch"
                  data-mark={markOf(i)}
                  data-signal={column.series.signal}
                  style={toneOf(colorOf(i, column.series))}
                />
              ) : (
                <Swatch
                  index={i}
                  signal={swatchOf(column.series.signal)}
                  color={colorOf(i, column.series)}
                />
              )}
              {name(column)}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="dz-chart-body">
        <div className="dz-chart-y" aria-hidden="true">
          {model.empty
            ? null
            : model.y.ticks.map((tick) => (
                <span key={tick} style={{ top: model.toY(tick) * height }}>
                  {read(tick)}
                </span>
              ))}
        </div>
        <div ref={plotBox} className="dz-chart-plot" style={{ height }}>
          {model.empty
            ? null
            : model.y.ticks.map((tick) => (
                <div
                  key={tick}
                  className="dz-chart-rule"
                  data-zero={tick === 0 || undefined}
                  style={{ top: model.toY(tick) * height }}
                />
              ))}
          {kind === 'area' && (!model.empty || waiting)
            ? model.columns.map(({ series: one }, i) => (
                <div
                  key={one.key}
                  ref={(element) => {
                    if (element) areas.current.set(one.key, element)
                    else areas.current.delete(one.key)
                  }}
                  className="dz-chart-area dz-fill"
                  data-mark={markOf(i)}
                  data-signal={one.signal}
                  style={toneOf(colorOf(i, one))}
                />
              ))
            : null}
          {bars && !model.empty ? <Bars model={model} height={height} /> : null}
          <span
            className="dz-chart-lines"
            aria-hidden="true"
            style={{ inset: -PAD, right: -PAD - leadRoom }}
          >
            <canvas ref={canvas} />
          </span>
          {model.empty
            ? null
            : limits.map((limit) => (
                <div
                  key={`${limit.label} ${limit.value}`}
                  className="dz-chart-limit"
                  data-signal={limit.signal}
                  style={{ top: model.toY(limit.value) * height }}
                >
                  <span>
                    {limit.label} {read(limit.value)}
                  </span>
                </div>
              ))}
          {bars && loading ? <Wire className="dz-chart-busy" signal="busy" options={BUSY} /> : null}
          {model.empty ? (
            loading ? null : (
              <div className="dz-chart-empty">
                <Wire signal="open" options={OFF} />
                {emptyText}
              </div>
            )
          ) : live ? (
            <Inspector
              model={model}
              labelledBy={caption}
              format={read}
              formatX={readX}
              missingText={missingText}
              bars={bars}
              onInspect={light}
            />
          ) : null}
        </div>
        {ends ? (
          <ul className="dz-chart-ends">
            {model.columns.map((column, i) => (
              <li key={column.series.key} style={{ top: labelYs[i] }}>
                {name(column)}
              </li>
            ))}
          </ul>
        ) : null}
        <div className="dz-chart-x" aria-hidden="true">
          {ticksX.map(({ key, at, label: text }) => (
            <span key={key} style={{ left: `${at * 100}%` }}>
              {text}
            </span>
          ))}
        </div>
      </div>

      <div className="dz-hidden dz-chart-data">
        {tableModel && !tableModel.empty ? (
          <Data
            model={tableModel}
            label={label}
            xLabel={xLabel}
            format={read}
            formatX={readX}
            missingText={missingText}
          />
        ) : null}
      </div>
      <span role="status" className="dz-hidden">
        {loading ? loadingText : null}
      </span>
    </figure>
  )
}
