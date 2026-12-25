import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { colorOf, styleOf } from '../chart/marks'
import type { PlotFrame } from '../chart/plot'
import { usePlot } from '../chart/use-plot'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { SeriesName, type SignalLabels, wordOf } from '../plot/legend'
import { lookOf, PlotMark } from '../plot/mark'
import { usePicked } from '../plot/picked'
import { writer } from '../plot/read'
import { Reader } from '../plot/reader'
import {
  type AxisModel,
  axisAt,
  cleanRadar,
  outline,
  placeOn,
  type RadarAxis,
  type RadarSeries,
  readRadar,
  type ShapeModel,
} from './shapes'
import { PAD, Web, type WebShape } from './web'
import './radar.css'

export interface RadarProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is compared. */
  label: ReactNode
  /** What is measured, clockwise from the top. From 3 to about 10 are easy to read. */
  axes: readonly RadarAxis[]
  /** One shape each. Up to 5 can be told apart. */
  series: readonly RadarSeries[]
  /**
   * The value at the edge of every axis that has no `max` of its own. When it is left out and no
   * axis has one, all axes share a scale that fits the largest value, so that further out is always
   * more. When axes are in different units, give each its own `max`: then only values on the same
   * axis can be compared.
   */
  max?: number | undefined
  /** Writes a value of an axis. */
  format?: ((value: number, axis: string) => string) | undefined
  /** Width of the picture in pixels, without the names around it. It is smaller where there is less room. */
  size?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a missing value. */
  missingText?: string | undefined
  /** Stands above the values until an axis is chosen. */
  hintText?: string | undefined
  /** Writes the two ends of an axis, when the axes differ. */
  rangeText?: ((from: string, to: string) => string) | undefined
  /** Heading of the axes in the table for assistive technology. */
  axisLabel?: string | undefined
  signalLabels?: SignalLabels | undefined
}

const RINGS = [0.25, 0.5, 0.75, 1] as const
/** More areas over each other than this cannot be told apart, so only their lines are drawn. */
const AREAS = 2
const percent = (share: number) => `${(share * 100).toFixed(2)}%`
/** A place from -1 to 1, as CSS counts it from the left and the top. */
const inBox = (n: number) => percent((n + 1) / 2)

function Swatch({ index, color }: { index: number; color: Tone | undefined }) {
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
          signal: 'idle',
          style: styleOf(index, color),
        },
      ],
    }),
    [index, color],
  )
  usePlot(canvas, frame, { pad: 3, weight: 1.5 })
  return (
    <span className="dz-radar-swatch" aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

/** Keeps the canvas showing the shapes. */
function useWeb(shapes: readonly WebShape[], picked: string | null) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const web = useRef<Web | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!canvas.current) return
    const made = new Web(canvas.current, first.current)
    web.current = made
    return () => {
      made.destroy()
      web.current = null
    }
  }, [])
  useEffect(() => web.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => web.current?.update(shapes), [shapes])
  useEffect(() => web.current?.pick(picked), [picked])
  return canvas
}

interface PictureProps {
  id: string
  axes: readonly AxisModel[]
  shapes: readonly ShapeModel[]
  shared: boolean
  size: number
  axis: number | null
  /** The shape that the others step back for. */
  only: string | null
  onRead: (axis: number | null) => void
  read: (value: number | null, axis: number) => string
  textOf: (axis: number) => string
  rangeText: (from: string, to: string) => string
}

function Picture(props: PictureProps) {
  const { id, axes, shapes, shared, size, axis, only, onRead, read, textOf, rangeText } = props
  const live = useLive()
  const count = axes.length
  const drawn = useMemo(
    () =>
      shapes.map(
        ({ key, series, far }, i): WebShape => ({
          key,
          far,
          signal: series.signal ?? 'idle',
          style: styleOf(i, colorOf(i, series)),
        }),
      ),
    [shapes],
  )
  const canvas = useWeb(drawn, only)
  const corners = (far: number) =>
    axes
      .map((_, i) => placeOn(i, count, far * 50))
      .map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`)
      .join(' ')
  return (
    <div className="dz-radar-room">
      <div className="dz-radar-web" style={{ '--dz-radar-size': `${size}px` } as CSSProperties}>
        <svg className="dz-radar-grid" viewBox="-50 -50 100 100" aria-hidden="true">
          {RINGS.map((far) =>
            count > 2 ? (
              <polygon key={far} points={corners(far)} />
            ) : (
              <circle key={far} r={far * 50} />
            ),
          )}
          {axes.map(({ key }, i) => {
            const [x, y] = placeOn(i, count, 50)
            return <line key={key} x2={x} y2={y} data-picked={i === axis || undefined} />
          })}
        </svg>
        {shapes.map(({ key, series, far }, i) => {
          if (only === null ? shapes.length > AREAS : only !== key) return null
          const lines = outline(
            far.map((one, at) => (one === null ? null : placeOn(at, count, one))),
          )
          // Only a whole shape has an inside.
          const [line = []] = lines
          if (far.includes(null) || count < 3) return null
          return (
            <div
              key={key}
              className="dz-radar-area"
              style={{
                clipPath: `polygon(${line.map(([x, y]) => `${inBox(x)} ${inBox(y)}`).join(', ')})`,
              }}
            >
              <PlotMark index={i} series={series} look={i === 0 ? 0 : 3} />
            </div>
          )
        })}
        <span className="dz-radar-canvas" style={{ inset: -PAD }} aria-hidden="true">
          <canvas ref={canvas} />
        </span>
        {shared && count > 0
          ? [0.5, 1].map((far) => {
              const { min = 0, max = 1 } = axes[0] ?? {}
              return (
                <span
                  key={far}
                  className="dz-radar-tick"
                  style={{ top: inBox(-far) }}
                  aria-hidden="true"
                >
                  {read(min + (max - min) * far, 0)}
                </span>
              )
            })
          : null}
        {axes.map(({ key, label, min, max }, i) => {
          const [x, y] = placeOn(i, count)
          return (
            <span
              key={key}
              className="dz-radar-name"
              data-picked={i === axis || undefined}
              data-beside={Math.abs(x) > 0.8 || undefined}
              data-over={Math.abs(x) < 0.3 || undefined}
              title={label}
              aria-hidden="true"
              style={{
                left: `calc(${inBox(x)} + ${(x * 12).toFixed(1)}px)`,
                top: `calc(${inBox(y)} + ${(y * 12).toFixed(1)}px)`,
                translate: `${((x - 1) * 50).toFixed(1)}% ${((y - 1) * 50).toFixed(1)}%`,
                textAlign: x > 0.3 ? 'left' : x < -0.3 ? 'right' : 'center',
              }}
            >
              <span>{label}</span>
              {shared ? null : (
                <span className="dz-radar-range">{rangeText(read(min, i), read(max, i))}</span>
              )}
            </span>
          )
        })}
        {axis === null
          ? null
          : shapes.map(({ key, series, far }, i) => {
              const one = far[axis]
              if (one === null || one === undefined) return null
              const [x, y] = placeOn(axis, count, one)
              const { style, ...look } = lookOf(i, series)
              return (
                <span
                  key={key}
                  className="dz-radar-node"
                  {...look}
                  style={{ ...style, left: inBox(x), top: inBox(y) }}
                />
              )
            })}
        {live ? (
          <Reader
            labelledBy={id}
            count={count}
            index={axis}
            onRead={onRead}
            textOf={textOf}
            find={(x, y, box) => axisAt(x - box.width / 2, y - box.height / 2, count)}
          />
        ) : null}
      </div>
    </div>
  )
}

/** Shapes over each other, one for each thing that is compared, with an axis for each measure. */
export function Radar({
  label,
  axes,
  series,
  max,
  format,
  size = 300,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  hintText = 'Choose an axis to read it',
  rangeText = (from, to) => `${from} to ${to}`,
  axisLabel = 'Axis',
  signalLabels,
  ...rest
}: RadarProps) {
  const id = useId()
  const locale = useLocale()
  const [only, setOnly] = useState<string | null>(null)

  // These lists are usually written inline, so they are compared by what is in them.
  const key = JSON.stringify(cleanRadar(axes, series))
  const model = useMemo(() => {
    const [allAxes, allSeries] = JSON.parse(key) as [RadarAxis[], RadarSeries[]]
    return readRadar(allAxes, allSeries, max)
  }, [key, max])
  const axisKeys = useMemo(() => model.axes.map((one) => one.key), [model])
  const [picked, setAxis] = usePicked(axisKeys)
  const chosen = model.shapes.some((shape) => shape.key === only) ? only : null

  const number = useMemo(() => writer(locale), [locale])
  const read = (value: number | null, at: number) =>
    value === null ? missingText : (format?.(value, model.axes[at]?.key ?? '') ?? number(value))
  const named = model.shapes.length > 1 || model.shapes.some((shape) => wordOf(shape.series.signal))

  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={model.empty}
      height={size}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <div className="dz-radar-body">
        <Picture
          id={id}
          axes={model.axes}
          shapes={model.shapes}
          shared={model.shared}
          size={size}
          axis={picked}
          only={chosen}
          onRead={setAxis}
          read={read}
          rangeText={rangeText}
          textOf={(i) =>
            `${model.axes[i]?.label ?? ''}: ${model.shapes
              .map(({ series: one, numbers }) => `${one.label} ${read(numbers[i] ?? null, i)}`)
              .join(', ')}`
          }
        />
        {/* The table below says the same. */}
        <div className="dz-radar-side" aria-hidden="true">
          <span className="dz-radar-hint" data-picked={picked !== null || undefined}>
            {picked === null ? hintText : model.axes[picked]?.label}
          </span>
          <ul className="dz-radar-list" onPointerLeave={() => setOnly(null)}>
            {model.shapes.map((shape, i) => (
              <li
                key={shape.key}
                data-back={(chosen !== null && chosen !== shape.key) || undefined}
                onPointerEnter={() => setOnly(shape.key)}
              >
                {named ? <Swatch index={i} color={colorOf(i, shape.series)} /> : null}
                <SeriesName series={shape.series} labels={signalLabels} />
                <span className="dz-radar-value">
                  {picked === null ? null : read(shape.numbers[picked] ?? null, picked)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <PlotData>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{axisLabel}</th>
              {model.shapes.map((shape) => (
                <th key={shape.key} scope="col">
                  {shape.series.label}
                  {wordOf(shape.series.signal, signalLabels)
                    ? `: ${wordOf(shape.series.signal, signalLabels)}`
                    : null}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {model.axes.map((one, i) => (
              <tr key={one.key}>
                <th scope="row">{one.label}</th>
                {model.shapes.map((shape) => (
                  <td key={shape.key}>{read(shape.numbers[i] ?? null, i)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </PlotData>
    </PlotFigure>
  )
}
