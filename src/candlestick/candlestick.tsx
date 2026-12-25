import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { dateFormat, decimals } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { Legend, LegendItem } from '../plot/legend'
import { shortWriter, writer } from '../plot/read'
import { Reader, Readout } from '../plot/reader'
import { RangeSlider } from '../range-slider'
import { BETWEEN, Candles, type CandlesFrame, PAD, VOLUME } from './candles'
import { type Candle, type CandlestickDay, type Cut, cut, daysIn, dayTicks, readDays } from './days'
import './candlestick.css'

/** The first and the last day that are shown. */
export type CandlestickRange = readonly [from: Date, to: Date]

export interface CandlestickLabels {
  open: string
  high: string
  low: string
  close: string
  volume: string
  /** Said for a day that ended higher than it began, lower, or the same. */
  up: string
  down: string
  same: string
  /** Heading of the days in the table for assistive technology. */
  day: string
  /** Names a candle that holds more than one day. */
  span: (from: string, to: string) => string
  /** Under the picture, when a candle holds more than one row of the data. */
  merged: (count: string) => string
  /** Names the slider that chooses what is shown. */
  range: string
}

export interface CandlestickProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is traded, and in what currency. */
  label: ReactNode
  /** One object for each day, or hour, or week. With too many for the width, a candle holds a few. */
  data: readonly CandlestickDay[]
  /** The days that are shown. */
  range?: CandlestickRange | undefined
  /** All days when left out. */
  defaultRange?: CandlestickRange | undefined
  onRangeChange?: ((range: CandlestickRange) => void) | undefined
  /** The slider that chooses the days. There is none for less than 10 of them. */
  slider?: boolean | undefined
  /** Days without trade keep an empty place, where there is room. If not, the next day follows. */
  gaps?: boolean | undefined
  /** Colour of days that went up, which are hollow: one of the theme, or any CSS colour. */
  upColor?: Tone | undefined
  /** Colour of days that went down, which are filled. */
  downColor?: Tone | undefined
  /** Writes a price. */
  format?: ((value: number) => string) | undefined
  /** Writes a day, except under the axis. */
  formatX?: ((value: Date) => string) | undefined
  /** Height of the prices in pixels. Volumes are under them. */
  height?: number | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  labels?: Partial<CandlestickLabels> | undefined
}

const LABELS: CandlestickLabels = {
  open: 'open',
  high: 'high',
  low: 'low',
  close: 'close',
  volume: 'volume',
  up: 'up',
  down: 'down',
  same: 'unchanged',
  day: 'day',
  span: (from, to) => `${from} to ${to}`,
  merged: (count) => `${count} candles in one`,
  range: 'range shown',
}
/** Fewer days than this need no slider. */
const FEW = 10
const percent = (share: number) => `${(share * 100).toFixed(3)}%`

/** Of its own, because it is not there while there is nothing to show. */
function Drawing({ frame }: { frame: CandlesFrame }) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const candles = useRef<Candles | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    const box = canvas.current?.parentElement
    if (!canvas.current || !box) return
    const made = new Candles(canvas.current, box, first.current)
    candles.current = made
    return () => {
      made.destroy()
      candles.current = null
    }
  }, [])
  useEffect(() => candles.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => candles.current?.update(frame), [frame])
  return (
    <span className="dz-candles-canvas" style={{ inset: -PAD }} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

interface Cell {
  key: string
  label: string
  text: string
}
type Tell = (candle: Candle) => { title: string; rows: Cell[] }

interface PointsProps {
  id: string
  shown: Cut
  tell: Tell
}

/** Reads one candle. It has its own state, so that pointing does not render the rest again. */
function Points({ id, shown, tell }: PointsProps) {
  const { candles, view, merged } = shown
  const [picked, setPicked] = useState<number | null>(null)
  const slots = view.right - view.left
  /** The candle nearest to a place, counted in days from the first one. */
  const nearest = (slot: number) => {
    let best = 0
    let least = Number.POSITIVE_INFINITY
    candles.forEach(({ at }, i) => {
      const far = Math.abs(at - slot)
      if (far < least) [best, least] = [i, far]
    })
    return best
  }
  // Kept by its day, which is in the same candle or in a larger one when the picture changes.
  const index =
    picked === null
      ? null
      : Math.max(
          0,
          candles.findLastIndex(({ from }) => from <= picked),
        )
  const candle = index === null ? undefined : candles[index]
  const told = candle && tell(candle)
  const at = candle ? (candle.at - merged / 2 - view.left) / slots : 0
  const band = merged / slots
  const late = at + band / 2 > 0.5
  return (
    <Reader
      labelledBy={id}
      count={candles.length}
      index={index}
      // The last day is what most people come for.
      first={candles.length - 1}
      onRead={(next) => setPicked(next === null ? null : (candles[next]?.from ?? null))}
      textOf={(i) => {
        const one = candles[i]
        if (!one) return ''
        const { title, rows } = tell(one)
        return `${title}: ${rows.map(({ label, text }) => (text ? `${label} ${text}` : label)).join(', ')}`
      }}
      find={(x, _, box) => nearest(view.left + (x / box.width) * slots)}
    >
      {told ? (
        <span aria-hidden="true">
          <span className="dz-candles-band" style={{ left: percent(at), width: percent(band) }} />
          <Readout
            className="dz-candles-readout"
            title={told.title}
            rows={told.rows}
            side={late ? 'end' : 'start'}
            distance={percent(late ? 1 - at : at + band)}
            style={{ top: 0 }}
          />
        </span>
      ) : null}
    </Reader>
  )
}

interface DataProps {
  candles: readonly Candle[]
  label: ReactNode
  words: readonly string[]
  tell: Tell
}

const Data = memo(function Data({ candles, label, words, tell }: DataProps) {
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          {words.map((word) => (
            <th key={word} scope="col">
              {word}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {candles.map((candle) => {
          const { title, rows } = tell(candle)
          const texts = new Map(rows.map(({ key, text }) => [key, text]))
          return (
            <tr key={candle.from}>
              <th scope="row">{title}</th>
              {['open', 'high', 'low', 'close', 'volume'].slice(0, words.length - 1).map((key) => (
                <td key={key}>{texts.get(key)}</td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
})

/** Prices of every day: where it began and ended, how high and low it went, and how much was traded. */
export function Candlestick({
  label,
  data,
  range,
  defaultRange,
  onRangeChange,
  slider = true,
  gaps = true,
  upColor = 'good',
  downColor = 'ink',
  format,
  formatX,
  height = 260,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  labels,
  ...rest
}: CandlestickProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const [plot, width] = useWidth<HTMLDivElement>()
  const [own, setOwn] = useState<readonly [number, number] | null>(() =>
    defaultRange ? [defaultRange[0].getTime(), defaultRange[1].getTime()] : null,
  )
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])

  const days = useMemo(() => readDays(data), [data])
  const last = days.length - 1
  const asked = range ? ([range[0].getTime(), range[1].getTime()] as const) : own
  const [from, to] = asked ? daysIn(days, asked) : [0, Math.max(0, last)]
  // On the server the width is not known.
  const wide = width || 640
  const shown = useMemo(() => cut(days, from, to, wide, gaps), [days, from, to, wide, gaps])
  const { view, ticks, merged } = shown
  const frame = useMemo(
    (): CandlesFrame => ({ ...shown, up: upColor, down: downColor }),
    [shown, upColor, downColor],
  )
  const later = useLater(shown, 300)

  const digits = decimals(ticks)
  const write = useMemo(() => format ?? writer(locale, digits + 2), [format, locale, digits])
  const axis = format ?? shortWriter(locale, digits)
  const amount = useMemo(() => shortWriter(locale), [locale])
  const dayOf = useMemo(() => {
    const usual = dateFormat(
      days.map((day) => day.from),
      locale,
    )
    return (time: number) => (formatX ?? usual)(new Date(time))
  }, [days, locale, formatX])
  const change = useMemo(
    () => new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 2 }),
    [locale],
  )
  const names = useMemo(
    () => dayTicks(days, from, to, shown, width, locale),
    [days, from, to, shown, width, locale],
  )
  const tell = useMemo(
    (): Tell => (candle) => {
      const { open, high, low, close, volume } = candle
      const by = Math.abs((close - open) / open)
      const [first, final] = [dayOf(candle.from), dayOf(candle.to)]
      return {
        title: first === final ? first : words.span(first, final),
        rows: [
          { key: 'open', label: words.open, text: write(open) },
          { key: 'high', label: words.high, text: write(high) },
          { key: 'low', label: words.low, text: write(low) },
          { key: 'close', label: words.close, text: write(close) },
          {
            key: 'change',
            label: close > open ? words.up : close < open ? words.down : words.same,
            text: close !== open && Number.isFinite(by) ? change.format(by) : '',
          },
          ...(volume === null
            ? []
            : [{ key: 'volume', label: words.volume, text: amount(volume) }]),
        ],
      }
    },
    [words, write, amount, change, dayOf],
  )
  const still = useMemo(
    () => [...days, ...shown.candles].some(({ open, close }) => open === close),
    [days, shown],
  )
  const traded = view.volume > 0
  const whole = height + (traded ? BETWEEN + VOLUME : 0)
  const place = (value: number) => ({
    top: ((view.high - value) / (view.high - view.low || 1)) * height,
  })
  const choose = (next: readonly [number, number]) => {
    const [a, b] = [days[next[0]], days[next[1]]]
    if (!a || !b) return
    // At an end it stays there when more days come.
    setOwn([
      next[0] === 0 ? Number.NEGATIVE_INFINITY : a.from,
      next[1] === last ? Number.POSITIVE_INFINITY : b.from,
    ])
    onRangeChange?.([new Date(a.from), new Date(b.from)])
  }

  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={days.length === 0}
      height={height}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <Legend>
        <LegendItem index={1} look={1} series={{ color: upColor }}>
          {words.up}
        </LegendItem>
        <LegendItem index={0} look={0} series={{ color: downColor }}>
          {words.down}
        </LegendItem>
        {still ? (
          <LegendItem index={0} look={4} series={{ color: 'var(--dz-quiet)' }}>
            {words.same}
          </LegendItem>
        ) : null}
      </Legend>
      <div className="dz-candles-body">
        <div className="dz-candles-side" aria-hidden="true" style={{ height: whole }}>
          {ticks.map((tick) => (
            <span key={tick} className="dz-candles-tick" style={place(tick)}>
              {axis(tick)}
            </span>
          ))}
          {traded ? (
            <span key="volume" className="dz-candles-tick" style={{ top: height + BETWEEN + 6 }}>
              {amount(view.volume)}
            </span>
          ) : null}
        </div>
        <div ref={plot} className="dz-candles-plot" style={{ height: whole }}>
          {ticks.map((tick) => (
            <div key={tick} className="dz-candles-rule" style={place(tick)} />
          ))}
          <Drawing frame={frame} />
          {live ? <Points id={id} shown={shown} tell={tell} /> : null}
        </div>
        <div className="dz-candles-foot" aria-hidden="true">
          {names.map(({ key, at, label: text }) => (
            <span key={key} style={{ left: percent(at) }}>
              {text}
            </span>
          ))}
        </div>
      </div>
      {last + 1 >= FEW ? (
        <>
          {/* Always a line, so that nothing jumps when it is said. */}
          <p className="dz-candles-merged">
            {live && merged > 1 ? words.merged(amount(merged)) : null}
          </p>
          {slider ? (
            <RangeSlider
              label={words.range}
              min={0}
              max={last}
              value={[from, to]}
              onValueChange={choose}
              // A server may be in another time zone, so it writes no dates.
              format={(i) => (live ? dayOf(days[i]?.from ?? 0) : '')}
              valueText={(first, final) => (live ? words.span(first, final) : '')}
              className="dz-candles-range"
            />
          ) : null}
        </>
      ) : null}
      <PlotData>
        {later && later.candles.length > 0 ? (
          <Data
            candles={later.candles}
            label={label}
            words={[
              words.day,
              words.open,
              words.high,
              words.low,
              words.close,
              ...(later.view.volume > 0 ? [words.volume] : []),
            ]}
            tell={tell}
          />
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
