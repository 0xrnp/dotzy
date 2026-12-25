import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { styleOf } from '../chart/marks'
import type { ChartX } from '../chart/scale'
import { dateFormat, decimals } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import { Cloud, DOT, dotsOf, PAD, widthOf } from './cloud'
import { Inspector, type Reading } from './inspector'
import {
  reachOf,
  readPoints,
  type ScatterModel,
  type ScatterPoint,
  summaryOf,
  ticksX,
} from './points'
import './scatter.css'

export interface ScatterGroup {
  /** The value of the `group` field. */
  key: string
  /** The value itself when left out. */
  label?: string | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

export interface ScatterHeadings {
  name: string
  points: string
  lowest: string
  middle: string
  highest: string
}

type Field<Row> = Extract<keyof NoInfer<Row>, string>

export interface ScatterProps<Row extends object>
  extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is compared with what. */
  label: ReactNode
  /** One point each. Up to 5,000 stay quick. */
  data: readonly Row[]
  /** The field along x: numbers or dates. */
  x: Field<Row>
  /** The field along y: numbers. A row without both has no place, and is left out. */
  y: Field<Row>
  /** A field for the area of the mark. */
  size?: Field<Row> | undefined
  /** A field that tells points apart, by shape and colour. Up to 5 can be told apart. */
  group?: Field<Row> | undefined
  /** Order, names and colours of the groups. Those left out follow by themselves. */
  groups?: readonly ScatterGroup[] | undefined
  /** A field that names each point. A named point finds its new place when the data changes. */
  name?: Field<Row> | undefined
  /** What the axes, the size and the groups are. The names of the fields if left out. */
  xLabel?: string | undefined
  yLabel?: string | undefined
  sizeLabel?: string | undefined
  groupLabel?: string | undefined
  /** Writes a number or a date along x. */
  formatX?: ((value: ChartX) => string) | undefined
  /** Writes a number along y. */
  formatY?: ((value: number) => string) | undefined
  /** Writes a size. */
  formatSize?: ((value: number) => string) | undefined
  /** Height of the plot in pixels, without the labels around it. */
  height?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a size or a group that is missing. */
  missingText?: string | undefined
  /** Headings of the table for assistive technology. */
  headings?: Partial<ScatterHeadings> | undefined
}

const HEADINGS: ScatterHeadings = {
  name: 'Name',
  points: 'Points',
  lowest: 'lowest',
  middle: 'middle',
  highest: 'highest',
}
const OFF = { sag: 14, gap: 12 } as const
const BUSY = { strands: 1, every: 60 } as const
const GROUP_WIRE = { taper: false, swell: 0.4, every: 50 } as const
/** More rows than this say nothing one by one, so the table has one row for each group. */
const ROWS = 200

/** The mark of a group, for the names above the plot. */
function Mark({ look, reach, color }: { look: number; reach: number; color: Tone }) {
  const size = widthOf(reach)
  return (
    <svg
      className="dw-scatter-mark"
      viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
      width={size}
      height={size}
      fill={cssColor(color)}
      aria-hidden="true"
    >
      {dotsOf(look, reach).map(([x, y]) => (
        <rect key={`${x} ${y}`} x={x - DOT / 2} y={y - DOT / 2} width={DOT} height={DOT} />
      ))}
    </svg>
  )
}

interface DataProps {
  model: ScatterModel
  label: ReactNode
  names: readonly string[]
  /** Which columns there are, and what they are called. */
  xLabel: string
  yLabel: string
  sizeLabel: string | undefined
  groupLabel: string | undefined
  readX: (value: ChartX) => string
  readY: (value: number) => string
  readSize: (value: number | null) => string
  headings: ScatterHeadings
}

const Data = memo(function Data(props: DataProps) {
  const { model, label, names, xLabel, yLabel, sizeLabel, groupLabel, headings } = props
  const { readX, readY, readSize } = props
  const { points } = model
  if (points.length <= ROWS) {
    const named = points.some(({ name }) => name !== null)
    return (
      <table>
        <caption>{label}</caption>
        <thead>
          <tr>
            {named ? <th scope="col">{headings.name}</th> : null}
            {groupLabel ? <th scope="col">{groupLabel}</th> : null}
            <th scope="col">{xLabel}</th>
            <th scope="col">{yLabel}</th>
            {sizeLabel ? <th scope="col">{sizeLabel}</th> : null}
          </tr>
        </thead>
        <tbody>
          {points.map((point) => (
            <tr key={point.key}>
              {named ? <th scope="row">{point.name}</th> : null}
              {groupLabel ? <td>{names[point.group]}</td> : null}
              <td>{readX(point.x)}</td>
              <td>{readY(point.y)}</td>
              {sizeLabel ? <td>{readSize(point.size)}</td> : null}
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  const steps = [headings.lowest, headings.middle, headings.highest]
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{groupLabel ?? headings.name}</th>
          <th scope="col">{headings.points}</th>
          {[xLabel, yLabel].flatMap((axis) =>
            steps.map((step) => <th key={`${axis} ${step}`} scope="col">{`${axis}, ${step}`}</th>),
          )}
        </tr>
      </thead>
      <tbody>
        {names.map((name, i) => {
          const summary = summaryOf(points, i)
          if (!summary) return null
          return (
            <tr key={model.groups[i]}>
              <th scope="row">{groupLabel ? name : label}</th>
              <td>{summary.count}</td>
              {steps.map((step, k) => (
                <td key={`x ${step}`}>
                  {readX(model.x.dates ? new Date(summary.x[k] ?? 0) : (summary.x[k] ?? 0))}
                </td>
              ))}
              {steps.map((step, k) => (
                <td key={`y ${step}`}>{readY(summary.y[k] ?? 0)}</td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
})

export function Scatter<Row extends object>({
  label,
  data,
  x,
  y,
  size,
  group,
  groups,
  name,
  xLabel = x,
  yLabel = y,
  sizeLabel = size,
  groupLabel = group,
  formatX,
  formatY,
  formatSize,
  height = 260,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  headings,
  className,
  ...rest
}: ScatterProps<Row>) {
  const caption = useId()
  const locale = useLocale()
  const live = useLive()
  const { motion, revision } = useDotwork()
  const canvas = useRef<HTMLCanvasElement>(null)
  const cloud = useRef<Cloud | null>(null)
  const [plotBox, width] = useWidth<HTMLDivElement>()
  const [kept, setKept] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)

  // Usually written inline, so it is compared by what is in it.
  const groupsKey = JSON.stringify(groups ?? [])
  const known = useMemo(() => JSON.parse(groupsKey) as ScatterGroup[], [groupsKey])
  const model = useMemo(
    () =>
      readPoints(
        data,
        { x, y, size, group, name },
        group === undefined ? [] : known.map(({ key }) => key),
      ),
    [data, x, y, size, group, name, known],
  )
  const { points } = model
  const empty = points.length === 0
  const names = useMemo(
    () =>
      model.groups.map(
        (key) => known.find((one) => one.key === key)?.label ?? (key === '' ? missingText : key),
      ),
    [model.groups, known, missingText],
  )
  const colors = useMemo(
    () =>
      model.groups.map(
        (key, i): Tone =>
          known.find((one) => one.key === key)?.color ?? styleOf(i).color ?? 'accent',
      ),
    [model.groups, known],
  )
  const counts = useMemo(() => {
    const all = model.groups.map(() => 0)
    for (const { group: at } of points) all[at] = (all[at] ?? 0) + 1
    return all
  }, [model.groups, points])

  const readers = useMemo(() => {
    const number = (more: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: more })
    const plain = number(2)
    const alongY = number(decimals(model.y.ticks) + 2)
    const date = dateFormat(model.x.dates ? points.map((point) => Number(point.x)) : [], locale)
    return {
      x:
        formatX ??
        ((value: ChartX) =>
          value instanceof Date
            ? date(value)
            : typeof value === 'number'
              ? plain.format(value)
              : value),
      y: formatY ?? ((value: number) => alongY.format(value)),
      size: (value: number | null) =>
        value === null ? missingText : (formatSize?.(value) ?? plain.format(value)),
      count: (value: number) => plain.format(value),
    }
  }, [locale, model, points, formatX, formatY, formatSize, missingText])

  const only = model.groups.indexOf(pointed ?? kept ?? '\n')
  const shown = only < 0 ? null : only

  useEffect(() => {
    if (!canvas.current) return
    const made = new Cloud(canvas.current, 'off')
    cloud.current = made
    return () => {
      made.destroy()
      cloud.current = null
    }
  }, [])
  useEffect(() => cloud.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => cloud.current?.update({ points, colors }), [points, colors])
  useEffect(() => cloud.current?.show(shown), [shown])

  const ticks = useMemo(
    () => (empty ? [] : ticksX(model.x, width, locale, readers.x, formatX !== undefined)),
    [empty, model.x, width, locale, readers, formatX],
  )
  const toY = (value: number) => ((model.y.max - value) / (model.y.max - model.y.min)) * height
  // A large table takes a few frames to build, so it waits until the points have moved.
  const tableModel = useLater(model, 500)
  const words = { ...HEADINGS, ...headings }
  const grouped = group !== undefined

  const read = useCallback(
    (point: ScatterPoint): Reading => ({
      title: point.name ?? (grouped ? (names[point.group] ?? '') : null),
      rows: [
        ...(groupLabel && point.name !== null
          ? [{ label: groupLabel, text: names[point.group] ?? '' }]
          : []),
        { label: xLabel, text: readers.x(point.x) },
        { label: yLabel, text: readers.y(point.y) },
        ...(sizeLabel ? [{ label: sizeLabel, text: readers.size(point.size) }] : []),
      ],
    }),
    [grouped, names, readers, xLabel, yLabel, sizeLabel, groupLabel],
  )

  const { sizes } = model
  const largest = sizes ? reachOf(sizes.most, sizes.most) : 1
  const smallest = sizes ? reachOf(sizes.least, sizes.most) : 1

  return (
    <figure
      {...rest}
      className={className ? `dw-scatter ${className}` : 'dw-scatter'}
      aria-labelledby={caption}
      aria-busy={loading || undefined}
    >
      <figcaption id={caption}>{label}</figcaption>
      {grouped && !empty ? (
        <div className="dw-scatter-groups">
          {model.groups.map((key, i) => (
            <button
              key={key}
              type="button"
              aria-pressed={kept === key}
              data-back={(shown !== null && shown !== i) || undefined}
              onClick={() => setKept(kept === key ? null : key)}
              onPointerEnter={(event) => {
                // A finger that presses would light the group twice.
                if (event.pointerType !== 'touch') setPointed(key)
              }}
              onPointerLeave={() => setPointed(null)}
            >
              <Mark look={i} reach={1} color={colors[i] ?? 'accent'} />
              {names[i]} <small>{readers.count(counts[i] ?? 0)}</small>
              <Wire signal={kept === key ? 'lit' : 'idle'} options={GROUP_WIRE} />
            </button>
          ))}
        </div>
      ) : null}

      {empty ? null : (
        <span className="dw-scatter-axis" aria-hidden="true">
          {yLabel}
        </span>
      )}
      <div className="dw-scatter-body">
        <div className="dw-scatter-y" aria-hidden="true">
          {model.y.ticks.map((tick) => (
            <span key={tick} style={{ top: toY(tick) }}>
              {readers.y(tick)}
            </span>
          ))}
        </div>
        <div ref={plotBox} className="dw-scatter-plot" style={{ height }}>
          {model.y.ticks.map((tick) => (
            <div
              key={tick}
              className="dw-scatter-rule"
              data-zero={tick === 0 || undefined}
              style={{ top: toY(tick) }}
            />
          ))}
          <span className="dw-scatter-canvas" style={{ inset: -PAD }} aria-hidden="true">
            <canvas ref={canvas} />
          </span>
          {empty ? (
            <div className="dw-scatter-empty">
              {loading ? (
                <Wire signal="busy" options={BUSY} />
              ) : (
                <>
                  <Wire signal="open" options={OFF} />
                  {emptyText}
                </>
              )}
            </div>
          ) : live ? (
            <Inspector
              points={points}
              width={width}
              height={height}
              labelledBy={caption}
              only={shown}
              read={read}
              markOf={({ group: at }) => (
                <Mark look={at} reach={1} color={colors[at] ?? 'accent'} />
              )}
            />
          ) : null}
          {loading && !empty ? (
            <Wire className="dw-scatter-busy" signal="busy" options={BUSY} />
          ) : null}
        </div>
        <div className="dw-scatter-x" aria-hidden="true">
          {ticks.map(({ key, at, label: text }) => (
            <span key={key} style={{ left: `${at * 100}%` }}>
              {text}
            </span>
          ))}
        </div>
      </div>
      {empty ? null : (
        <div className="dw-scatter-foot" aria-hidden="true">
          <span className="dw-scatter-sizes">
            {sizes && sizeLabel ? (
              <>
                {sizeLabel}
                <Mark look={0} reach={smallest} color="var(--dw-quiet)" />
                {readers.size(sizes.least)}
                <Mark look={0} reach={largest} color="var(--dw-quiet)" />
                {readers.size(sizes.most)}
              </>
            ) : null}
          </span>
          <span>{xLabel}</span>
        </div>
      )}

      <div className="dw-hidden dw-scatter-data">
        {tableModel && tableModel.points.length > 0 ? (
          <Data
            model={tableModel}
            label={label}
            names={names}
            xLabel={xLabel}
            yLabel={yLabel}
            sizeLabel={sizeLabel}
            groupLabel={groupLabel}
            readX={readers.x}
            readY={readers.y}
            readSize={readers.size}
            headings={words}
          />
        ) : null}
      </div>
      <span role="status" className="dw-hidden">
        {loading ? loadingText : null}
      </span>
    </figure>
  )
}
