import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  memo,
  type ReactNode,
  useId,
  useMemo,
  useState,
} from 'react'
import { type ChartSeries, type ChartThreshold, xTicks } from '../chart/model'
import { type ChartX, decimals } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { Legend, LegendItem, SeriesName, type SignalLabels, wordOf } from '../plot/legend'
import { PlotMark } from '../plot/mark'
import { usePicked } from '../plot/picked'
import { numberOf, shareWriter, shortWriter, uniqueKeys, writer } from '../plot/read'
import { Reader, Readout } from '../plot/reader'
import {
  type BarChartKind,
  type BarModel,
  type BarRow,
  isTight,
  MOST,
  readBars,
  rowsFor,
} from './bars'
import './bar-chart.css'

export interface BarChartProps<Row extends object>
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is measured, and in what. */
  label: ReactNode
  /**
   * One object for each group or stack. 200 are drawn at most, and fewer where they would be too
   * thin to see: the last ones along `x` when it is numbers or dates, and otherwise the first.
   */
  data: readonly Row[]
  /** The field that names a group or stack: text, numbers or dates. */
  x: Extract<keyof NoInfer<Row>, string>
  /** One part each. A value that is not a finite number is missing. Up to 5 can be told apart. */
  series: readonly (ChartSeries & { key: Extract<keyof NoInfer<Row>, string> })[]
  /**
   * `grouped` puts the parts beside each other, `stacked` on top of each other, and `share` makes
   * every stack 100%. What is below zero goes down from zero.
   */
  kind?: BarChartKind | undefined
  /** Bars that run sideways, with room for long names. */
  horizontal?: boolean | undefined
  /** Writes the sum at the end of every stack, where there is room for it. */
  totals?: boolean | undefined
  /** Writes a value, on the axis and in the box beside a bar. */
  format?: ((value: number) => string) | undefined
  /** Writes the name of a group or stack. */
  formatX?: ((value: ChartX) => string) | undefined
  /** Height of the plot in pixels. Bars that run sideways take what they need when left out. */
  height?: number | undefined
  /** Lines across at a value, such as a limit. Not for `share`. */
  thresholds?: readonly ChartThreshold[] | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a missing value. */
  missingText?: string | undefined
  /** Under the picture, when there are more rows than are drawn. */
  hiddenText?: ((count: string) => string) | undefined
  /** Name the button that stops live bars and lets them go on. */
  pauseLabel?: string | undefined
  playLabel?: string | undefined
  /** Names the sum of a stack. */
  totalLabel?: string | undefined
  /** Heading of the names in the table for assistive technology. The field's name if left out. */
  xLabel?: string | undefined
  signalLabels?: SignalLabels | undefined
}

/** Width of a character in the totals, in pixels. Generous, so that they never touch. */
const CHARACTER = 8
const percent = (share: number) => `${(share * 100).toFixed(3)}%`

interface BarsProps {
  model: BarModel
  series: readonly ChartSeries[]
  horizontal: boolean
  totals: readonly string[] | null
}

const Bars = memo(function Bars({ model, series, horizontal, totals }: BarsProps) {
  const { rows } = model
  return rows.map((row, i) => {
    const band = 1 / rows.length
    return (
      <div
        key={row.key}
        className="dz-bars-row"
        style={
          horizontal
            ? { top: percent(i * band), height: percent(band) }
            : { left: percent(i * band), width: percent(band) }
        }
      >
        <div className="dz-bars-inner">
          {row.bars.map((bar) => {
            const size = percent(bar.to - bar.from)
            return (
              <div
                key={bar.key}
                className="dz-bars-bar"
                data-below={bar.below || undefined}
                style={
                  horizontal
                    ? {
                        insetInlineStart: percent(bar.from),
                        width: size,
                        top: percent(bar.at),
                        height: percent(bar.thick),
                      }
                    : {
                        bottom: percent(bar.from),
                        height: size,
                        left: percent(bar.at),
                        width: percent(bar.thick),
                      }
                }
              >
                <PlotMark index={bar.series} series={series[bar.series]} />
              </div>
            )
          })}
          {totals?.[i] ? (
            <span
              className="dz-bars-total"
              style={
                horizontal ? { insetInlineStart: percent(row.end) } : { bottom: percent(row.end) }
              }
            >
              {totals[i]}
            </span>
          ) : null}
        </div>
      </div>
    )
  })
})

interface DataProps {
  model: BarModel
  series: readonly ChartSeries[]
  label: ReactNode
  heading: string
  totalLabel: string | null
  nameOf: (index: number) => string
  read: (row: BarRow, value: number | null) => string
}

const Data = memo(function Data(props: DataProps) {
  const { model, series, label, heading, totalLabel, nameOf, read } = props
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{heading}</th>
          {series.map(({ key, label: name }) => (
            <th key={key} scope="col">
              {name}
            </th>
          ))}
          {totalLabel === null ? null : <th scope="col">{totalLabel}</th>}
        </tr>
      </thead>
      <tbody>
        {model.rows.map((row, i) => (
          <tr key={row.key}>
            <th scope="row">{nameOf(i)}</th>
            {series.map(({ key }, k) => (
              <td key={key}>{read(row, row.numbers[k] ?? null)}</td>
            ))}
            {totalLabel === null ? null : <td>{read({ ...row, size: 0 }, row.total)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  )
})

interface PointsProps {
  id: string
  model: BarModel
  horizontal: boolean
  series: readonly ChartSeries[]
  totalLabel: string | null
  missingText: string
  nameOf: (index: number) => string
  read: (row: BarRow, value: number | null) => string
}

/** Reads one group or stack. It has its own state, so that pointing does not render the bars again. */
function Points(props: PointsProps) {
  const { id, model, horizontal, series, totalLabel, missingText, nameOf, read } = props
  const { rows } = model
  const keys = useMemo(() => rows.map(({ key }) => key), [rows])
  const [index, setPicked] = usePicked(keys)
  const rowsOf = (i: number) => {
    const row = rows[i]
    if (!row) return []
    const parts = series.map(({ key, label, signal }, k) => ({
      key,
      label,
      text: read(row, row.numbers[k] ?? null),
      signal,
    }))
    const total = row.total === null ? missingText : read({ ...row, size: 0 }, row.total)
    return totalLabel === null
      ? parts
      : [...parts, { key: 'dz-total', label: totalLabel, text: total, signal: undefined }]
  }
  const band = 1 / Math.max(1, rows.length)
  const at = (index ?? 0) * band
  const late = at + band / 2 > 0.5
  return (
    <Reader
      labelledBy={id}
      count={rows.length}
      index={index}
      onRead={setPicked}
      textOf={(i) =>
        `${nameOf(i)}: ${rowsOf(i)
          .map(({ label, text }) => `${label} ${text}`)
          .join(', ')}`
      }
      find={(x, y, box) => {
        const share = horizontal ? y / box.height : x / box.width
        return Math.min(rows.length - 1, Math.max(0, Math.floor(share * rows.length)))
      }}
      down={horizontal}
    >
      {index === null ? null : (
        <span aria-hidden="true">
          <span
            className="dz-bars-band"
            style={
              horizontal
                ? { insetInline: 0, top: percent(at), height: percent(band) }
                : { insetBlock: 0, left: percent(at), width: percent(band) }
            }
          />
          <Readout
            className="dz-bars-readout"
            title={nameOf(index)}
            rows={rowsOf(index)}
            side={horizontal || late ? 'end' : 'start'}
            distance={horizontal ? '0px' : percent(late ? 1 - at : at + band)}
            style={
              !horizontal
                ? { top: 0 }
                : late
                  ? { bottom: percent(1 - at) }
                  : { top: percent(at + band) }
            }
          />
        </span>
      )}
    </Reader>
  )
}

/** Parts beside each other, on top of each other, or as shares of a whole. */
export function BarChart<Row extends object>({
  label,
  data,
  x,
  series: given,
  kind = 'grouped',
  horizontal = false,
  totals = false,
  format,
  formatX,
  height: wanted,
  thresholds,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  hiddenText = (count) => `${count} more are not drawn.`,
  pauseLabel = 'Pause',
  playLabel = 'Play',
  totalLabel = 'in all',
  xLabel = x,
  signalLabels,
  ...rest
}: BarChartProps<Row>) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const { motion } = useDotzy()
  const [paused, setPaused] = useState(false)
  const [plot, width] = useWidth<HTMLDivElement>()

  // These lists are usually written inline, so they are compared by what is in them.
  const seriesKey = JSON.stringify(given)
  const limitsKey = JSON.stringify(kind === 'share' ? [] : (thresholds ?? []))
  const beside = kind === 'grouped' ? given.length : 1
  const fits = horizontal || width === 0 ? MOST : rowsFor(width, beside)
  // Another width reads the data again only when that changes how much is drawn.
  const most = data.length > fits ? fits : MOST
  const { model, series, limits } = useMemo(() => {
    const all = JSON.parse(seriesKey) as ChartSeries[]
    // What is no number has become `null` on the way.
    const lines = (JSON.parse(limitsKey) as ChartThreshold[]).filter(
      ({ value }) => numberOf(value) !== null,
    )
    const read = readBars(data, x, all, lines, kind, locale, most)
    const keys = uniqueKeys(all.map(({ key }) => key))
    return {
      model: read,
      limits: lines,
      series: all.map((one, i) => ({ ...one, key: keys[i] ?? one.key })),
    }
  }, [data, x, seriesKey, limitsKey, kind, locale, most])
  const tableModel = useLater(model, 300)

  const share = useMemo(() => shareWriter(locale), [locale])
  const write = useMemo(() => {
    const digits = decimals(model.ticks) + 2
    return format ?? writer(locale, kind === 'share' ? 2 : digits)
  }, [format, locale, model, kind])
  const axis = format ?? shortWriter(locale, decimals(model.ticks))
  const readTick = kind === 'share' ? share : axis
  const read = useMemo(
    () => (row: BarRow, value: number | null) =>
      value === null
        ? missingText
        : kind === 'share' && row.size > 0
          ? `${write(value)} (${share(value / row.size)})`
          : write(value),
    [missingText, kind, share, write],
  )
  const nameOf = useMemo(() => {
    const { values, formatX: usual } = model.names
    return (i: number) => {
      const value = values[i]
      return value === undefined ? '' : (formatX ?? usual)(value)
    }
  }, [model, formatX])

  const count = model.rows.length
  const stacked = kind !== 'grouped'
  const each = Math.max(36, stacked ? 0 : series.length * 13 + 10)
  const height = wanted ?? (horizontal && count > 0 ? count * each : 240)
  const sums = useMemo(() => {
    if (!totals || !stacked) return null
    const texts = model.rows.map(({ total }) => (total === null ? '' : axis(total)))
    const longest = texts.reduce((most, text) => Math.max(most, text.length), 0) * CHARACTER
    const room = horizontal ? height / count >= 16 : width === 0 || width / count >= longest
    return room ? texts : null
  }, [totals, stacked, model, axis, horizontal, height, count, width])
  // Room after the longest bar for what is written there.
  const after =
    sums && horizontal
      ? sums.reduce((most, text) => Math.max(most, text.length), 0) * CHARACTER + 10
      : 0

  const names = useMemo(
    () => (horizontal ? [] : xTicks(model.names, 'bar', width, formatX)),
    [horizontal, model, width, formatX],
  )
  const limitKeys = uniqueKeys(limits.map((limit) => `${limit.label} ${limit.value}`))
  const moves =
    !model.empty &&
    motion === 'lively' &&
    series.some(({ signal }) => signal === 'live' || signal === 'busy')
  const named = series.length > 1 || series.some(({ signal }) => wordOf(signal))
  const place = (value: number): CSSProperties =>
    horizontal
      ? { insetInlineStart: percent(model.place(value)) }
      : { bottom: percent(model.place(value)) }
  // Numbers beside each other must not touch, so every second one goes when there is no room.
  const widest = model.ticks.reduce((most, tick) => Math.max(most, readTick(tick).length), 0)
  const crowded = horizontal && width > 0 && model.ticks.length * (widest * CHARACTER + 10) > width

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
      turn={
        live && moves
          ? { paused, label: paused ? playLabel : pauseLabel, onPress: () => setPaused(!paused) }
          : null
      }
    >
      {named ? (
        <Legend>
          {series.map((one, i) => (
            <LegendItem key={one.key} index={i} series={one}>
              <SeriesName series={one} labels={signalLabels} />
            </LegendItem>
          ))}
        </Legend>
      ) : null}
      <div
        className="dz-bars-body"
        data-across={horizontal || undefined}
        data-tight={
          (!horizontal && width > 0 && isTight(width, model.rows.length, beside)) || undefined
        }
        data-paused={(moves && paused) || undefined}
        data-totals={(sums && !horizontal) || undefined}
        style={{ '--dz-bars-after': `${after}px` } as CSSProperties}
      >
        <div className="dz-bars-side" aria-hidden="true" style={{ height }}>
          {horizontal
            ? model.rows.map((row, i) => (
                <span key={row.key} className="dz-bars-name" title={nameOf(i)}>
                  <span>{nameOf(i)}</span>
                </span>
              ))
            : model.ticks.map((tick) => (
                <span key={tick} className="dz-bars-tick" style={place(tick)}>
                  {readTick(tick)}
                </span>
              ))}
        </div>
        <div ref={plot} className="dz-bars-plot" style={{ height }}>
          {model.ticks.map((tick) => (
            <div
              key={tick}
              className="dz-bars-rule"
              data-zero={tick === 0 || undefined}
              style={place(tick)}
            />
          ))}
          <Bars model={model} series={series} horizontal={horizontal} totals={sums} />
          {limits.map((limit, i) => (
            <div
              key={limitKeys[i]}
              className="dz-bars-limit"
              data-signal={limit.signal}
              style={place(limit.value)}
            >
              <span className="dz-bars-limit-name">
                {limit.label} {write(limit.value)}
              </span>
            </div>
          ))}
          {live ? (
            <Points
              id={id}
              model={model}
              horizontal={horizontal}
              series={series}
              totalLabel={stacked ? totalLabel : null}
              missingText={missingText}
              nameOf={nameOf}
              read={read}
            />
          ) : null}
        </div>
        <div className="dz-bars-foot" aria-hidden="true">
          {horizontal
            ? model.ticks.map((tick, i) =>
                crowded && i % 2 === 1 ? null : (
                  <span key={tick} style={place(tick)}>
                    {readTick(tick)}
                  </span>
                ),
              )
            : names.map(({ key, at, label: text }) => (
                <span key={key} style={{ left: percent(at) }}>
                  {text}
                </span>
              ))}
        </div>
      </div>
      {model.hidden > 0 ? (
        <p className="dz-bars-note">{hiddenText(writer(locale)(model.hidden))}</p>
      ) : null}
      <PlotData>
        {tableModel && !tableModel.empty ? (
          <Data
            model={tableModel}
            series={series}
            label={label}
            heading={xLabel}
            totalLabel={stacked ? totalLabel : null}
            nameOf={nameOf}
            read={read}
          />
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
