import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { decimals, numberTicks, spread } from '../chart/scale'
import { useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import { type Bin, readBins } from './bins'
import { BEND, type Lead, Leads, PAD } from './leads'
import './histogram.css'

export interface HistogramLabels {
  /** Names a percentile. */
  percentile: (percent: number) => string
  range: (from: string, to: string) => string
  /** The last bar, when a few values are far larger than the rest. */
  over: (limit: string) => string
  /** How many values there are up to the end of a bar. */
  upTo: (share: string) => string
  /** Headings of the table for assistive technology. */
  values: string
  count: string
  share: string
}

export interface HistogramProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is measured. */
  label: ReactNode
  /** Every single value, in any order. What is not a number is left out. */
  values: readonly number[]
  /** Marked by a wire each, in percent. */
  percentiles?: readonly number[] | undefined
  /** About how many bars. Chosen from the values when left out. */
  bins?: number | undefined
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Height of the plot in pixels, without what is around it. */
  height?: number | undefined
  /** The colour of the bars: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Keeps what is shown. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  labels?: Partial<HistogramLabels> | undefined
}

const LABELS: HistogramLabels = {
  percentile: (percent) => `p${percent}`,
  range: (from, to) => `${from} to ${to}`,
  over: (limit) => `over ${limit}`,
  upTo: (share) => `${share} up to here`,
  values: 'Values',
  count: 'Count',
  share: 'Share',
}
const PERCENTILES = [50, 95, 99] as const
const OFF = { sag: 14, gap: 12 } as const
const BUSY = { strands: 1, every: 60 } as const
/** Width of a character in the names, in pixels. Generous, so that they never touch. */
const CHARACTER = 8

export function Histogram({
  label,
  values,
  percentiles = PERCENTILES,
  bins: wanted,
  format,
  height = 200,
  color,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  labels,
  className,
  style,
  ...rest
}: HistogramProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const drawn = useRef<Leads | null>(null)
  const first = useRef(motion)
  const [plot, width] = useWidth<HTMLDivElement>()
  const [picked, setPicked] = useState<number | null>(null)
  const words = { ...LABELS, ...labels }

  const wantedPercents = percentiles.join()
  const model = useMemo(
    () => readBins(values, wantedPercents.split(',').filter(Boolean).map(Number), wanted),
    [values, wantedPercents, wanted],
  )
  const bins = model?.bins ?? []
  const last = bins.length - 1
  const index = picked === null ? null : Math.min(picked, last)

  const numbers = useMemo(() => {
    const edges = model ? [model.bins[0]?.from ?? 0, model.bins[0]?.to ?? 1] : []
    return {
      value: new Intl.NumberFormat(locale, { maximumFractionDigits: decimals(edges) + 1 }),
      count: new Intl.NumberFormat(locale),
      share: new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 }),
    }
  }, [model, locale])
  const read = format ?? ((value: number) => numbers.value.format(value))
  const rangeOf = (bin: Bin) =>
    bin.open
      ? words.over(read(bin.from))
      : model?.whole
        ? read(bin.from)
        : words.range(read(bin.from), read(bin.to))
  const shareOf = (bin: Bin) => numbers.share.format(bin.count / Math.max(1, model?.count ?? 1))
  const readingOf = (bin: Bin) =>
    `${rangeOf(bin)}: ${numbers.count.format(bin.count)}, ${shareOf(bin)}. ${words.upTo(numbers.share.format(bin.upTo))}`

  const marks = (model?.percentiles ?? []).map(({ percent, value }) => ({
    key: String(percent),
    name: words.percentile(percent),
    text: read(value),
    at: model?.toX(value) ?? 0,
  }))
  const room =
    Math.max(0, ...marks.flatMap(({ name, text }) => [name.length, text.length])) * CHARACTER + 12
  const fits = marks.length * room <= width
  // Names move apart when they are close. Their wires still stand where the values are.
  const lefts = fits
    ? spread(
        marks.map(({ at }) => at * width - room / 2),
        room,
        width - room,
      )
    : []
  const leadsKey = JSON.stringify(
    marks.map(({ key, at }, i): Lead => {
      const to = Math.round(at * width * 10) / 10
      return { key, from: fits ? (lefts[i] ?? 0) + room / 2 : to, to }
    }),
  )

  useEffect(() => {
    if (!canvas.current) return
    const made = new Leads(canvas.current, first.current)
    drawn.current = made
    return () => {
      made.destroy()
      drawn.current = null
    }
  }, [])
  useEffect(() => drawn.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => {
    if (width > 0) drawn.current?.update(JSON.parse(leadsKey) as Lead[])
  }, [leadsKey, width])

  const toY = (count: number) => (model ? (1 - count / (model.y.max || 1)) * height : height)
  const ticksX = model
    ? numberTicks(
        bins[0]?.from ?? 0,
        bins.findLast((bin) => !bin.open)?.to ?? 1,
        Math.max(2, width / 90),
      )
        .map((value) => ({ value, at: model.toX(value) }))
        .filter(({ at, value }) => {
          // One that would stick out of the page is left out.
          const half = (read(value).length * CHARACTER) / 2
          return at <= 1 && at * width + half <= width + CHARACTER
        })
    : []
  const tail = bins.at(-1)

  const point = (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    const at = Math.floor(((event.clientX - box.left) / box.width) * bins.length)
    setPicked(Math.min(last, Math.max(0, at)))
  }
  const shown = bins[index ?? 0]
  const bin = index === null ? undefined : shown

  return (
    <figure
      {...rest}
      className={className ? `dz-histogram ${className}` : 'dz-histogram'}
      style={
        color ? ({ '--dz-histogram-tone': cssColor(color), ...style } as CSSProperties) : style
      }
      aria-labelledby={id}
      aria-busy={loading || undefined}
    >
      <figcaption id={id}>{label}</figcaption>
      <div className="dz-histogram-body">
        {marks.length > 0 ? (
          <ul className="dz-histogram-names" data-fits={fits || undefined}>
            {marks.map(({ key, name, text }, i) => (
              <li key={key} style={fits ? { left: lefts[i], width: room } : undefined}>
                <span className="dz-histogram-name">{name}</span> <strong>{text}</strong>
              </li>
            ))}
          </ul>
        ) : null}
        <div className="dz-histogram-y" aria-hidden="true">
          {model?.y.ticks.map((tick) => (
            <span key={tick} style={{ top: toY(tick) }}>
              {numbers.count.format(tick)}
            </span>
          ))}
        </div>
        <div ref={plot} className="dz-histogram-plot" style={{ height }}>
          {model?.y.ticks.map((tick) => (
            <div
              key={tick}
              className="dz-histogram-rule"
              data-zero={tick === 0 || undefined}
              style={{ top: toY(tick) }}
            />
          ))}
          {bins.map((one, i) => (
            <div
              key={one.key}
              className="dz-histogram-bar"
              data-open={one.open || undefined}
              data-back={(index !== null && i > index) || undefined}
              data-picked={i === index || undefined}
              style={{
                left: `${(i / bins.length) * 100}%`,
                width: `${100 / bins.length}%`,
                height: one.count === 0 ? 0 : Math.max(2, height - toY(one.count)),
              }}
            >
              <div className={one.open ? 'dz-histogram-fill' : 'dz-histogram-fill dz-fill'} />
            </div>
          ))}
          {marks.map(({ key, at }) => (
            <span key={key} className="dz-histogram-cut" style={{ left: `${at * 100}%` }} />
          ))}
          <span
            className="dz-histogram-leads"
            style={{ inset: `${-BEND}px ${-PAD}px ${-PAD}px` }}
            aria-hidden="true"
          >
            <canvas ref={canvas} />
          </span>
          {live && shown ? (
            // A label, because a press anywhere in it is a press on the input.
            <label
              className="dz-histogram-inspect"
              onPointerMove={point}
              onPointerDown={point}
              onPointerLeave={() => {
                if (document.activeElement !== input.current) setPicked(null)
              }}
              // A press gives the keyboard this place to go on from. The default would take focus away.
              // It is read again, because a finger has left before its press arrives.
              onMouseDown={(event) => {
                event.preventDefault()
                input.current?.focus({ preventScroll: true })
                point(event)
              }}
            >
              <input
                ref={input}
                type="range"
                className="dz-histogram-input"
                min={0}
                max={last}
                step={1}
                value={index ?? 0}
                aria-labelledby={id}
                aria-valuetext={readingOf(shown)}
                onChange={(event) => setPicked(event.currentTarget.valueAsNumber)}
                onFocus={() => setPicked((now) => now ?? 0)}
                onBlur={() => setPicked(null)}
              />
            </label>
          ) : null}
          {model === null ? (
            <div className="dz-histogram-empty">
              {loading ? (
                <Wire signal="busy" options={BUSY} />
              ) : (
                <>
                  <Wire signal="open" options={OFF} />
                  {emptyText}
                </>
              )}
            </div>
          ) : loading ? (
            <Wire className="dz-histogram-busy" signal="busy" options={BUSY} />
          ) : null}
        </div>
        <div className="dz-histogram-x" aria-hidden="true">
          {ticksX.map(({ value, at }) => (
            <span key={value} style={{ left: `${at * 100}%` }}>
              {read(value)}
            </span>
          ))}
        </div>
        <div className="dz-histogram-foot" aria-hidden="true">
          <span>
            {bin
              ? `${rangeOf(bin)}: ${numbers.count.format(bin.count)}, ${shareOf(bin)}`
              : tail?.open
                ? `${words.over(read(tail.from))}: ${numbers.count.format(tail.count)}`
                : null}
          </span>
          <span>{bin ? words.upTo(numbers.share.format(bin.upTo)) : null}</span>
        </div>
      </div>
      {model === null ? null : (
        <div className="dz-hidden">
          <table>
            <caption>{label}</caption>
            <thead>
              <tr>
                <th scope="col">{words.values}</th>
                <th scope="col">{words.count}</th>
                <th scope="col">{words.share}</th>
              </tr>
            </thead>
            <tbody>
              {bins.map((one) => (
                <tr key={one.key}>
                  <th scope="row">{rangeOf(one)}</th>
                  <td>{numbers.count.format(one.count)}</td>
                  <td>{shareOf(one)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <span role="status" className="dz-hidden">
        {loading ? loadingText : null}
      </span>
    </figure>
  )
}
