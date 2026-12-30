import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  memo,
  type ReactNode,
  useCallback,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'
import { useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import type { SignalLabels } from '../plot/legend'
import { signalAt, uniqueKeys } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import { Status } from '../status'
import {
  type Cell,
  dayOf,
  daysFor,
  type Level,
  newestDay,
  periodOf,
  readDays,
  shareWriter,
  toDate,
  type UptimeDay,
} from './days'
import './uptime.css'

export interface UptimeService {
  id: string
  name: string
  /** What it is now. Trouble is `strained`, `failed` or `down`. */
  signal: Signal
  /** What it is now in your own words, instead of the word for its signal. */
  text?: string | undefined
  /** In any order. A day that is left out has no data. */
  days: readonly UptimeDay[]
}

/** How many services there are, and how many of them work or have trouble. Others are neither. */
export interface UptimeSummary {
  all: number
  working: number
  trouble: number
}

export interface UptimeLabels {
  /** Above the bars, when all days are shown. */
  period: (days: string) => string
  /** Above the bars, when there is no room for all days. */
  newest: (shown: string, days: string) => string
  /** After the share: how many days have data. */
  counted: (days: string, count: number) => string
  /** The kinds of days. */
  good: string
  some: string
  much: string
  none: string
  /** Names the list of bad days for assistive technology. */
  troubleDays: string
}

export interface UptimeProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the list of services. */
  label: ReactNode
  /**
   * One row each. The share beside a name is the mean of its days, and each day counts the same.
   * A day without a share counts as 1 when it is `live` or `strained`, and as 0 when it is `down`.
   * Days without data are left out of the mean. It is cut after two decimals and never rounded up,
   * so 100% means that nothing was wrong.
   */
  services: readonly UptimeService[]
  /**
   * How many days there are, up to `end`. The share is of all of them, also where only the newest
   * have room.
   */
  period?: number | undefined
  /** The last day, such as `2026-11-02`. The newest one of all services when left out. */
  end?: string | undefined
  /** From this share on a day is a good one, from 0 to 1. */
  goodFrom?: number | undefined
  /** Below this share a day had much trouble. */
  badBelow?: number | undefined
  /** The colour of what works: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** The sentence for all services together. It is read out when it changes. */
  summaryText?: ((summary: UptimeSummary) => string) | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  labels?: Partial<UptimeLabels> | undefined
  /** The words for what a service is now. */
  signalLabels?: SignalLabels | undefined
}

const LABELS: UptimeLabels = {
  period: (days) => (days === '1' ? 'The last day' : `The last ${days} days`),
  newest: (shown, days) => `The newest ${shown} of ${days} days. The share is of all ${days}.`,
  counted: (days, count) => (count === 1 ? 'of 1 day' : `of ${days} days`),
  good: 'no trouble',
  some: 'some trouble',
  much: 'much trouble',
  none: 'no data',
  troubleDays: 'Days with trouble',
}
const SIGNALS: Readonly<Record<Signal, string>> = {
  idle: 'not known',
  lit: 'works',
  live: 'works',
  busy: 'being worked on',
  done: 'works',
  strained: 'has trouble',
  failed: 'broken',
  down: 'down',
  open: 'switched off',
}
const WORKING: ReadonlySet<Signal> = new Set<Signal>(['live', 'lit', 'done'])
const TROUBLE: ReadonlySet<Signal> = new Set<Signal>(['strained', 'failed', 'down'])
const LEVELS: readonly Level[] = ['good', 'some', 'much', 'none']

const inEnglish = ({ all, working, trouble }: UptimeSummary) =>
  trouble > 0
    ? `${trouble} of ${all} ${trouble === 1 ? 'has' : 'have'} trouble`
    : working === all
      ? 'Everything works'
      : `${working} of ${all} ${working === 1 ? 'works' : 'work'}`

/** Width under which a name has a line of its own, in pixels. */
const NARROW = 480
const percent = (share: number) => `${(share * 100).toFixed(3)}%`
/** The dots of a mark are 4 pixels apart, and there are 2 pixels or more to the next mark. */
const thicknessOf = (pitch: number) => Math.min(24, Math.max(4, Math.floor((pitch - 2) / 4) * 4))

/** Every day. It stays as it is while the pointer moves over it. */
const Marks = memo(function Marks({ cells, width }: { cells: readonly Cell[]; width: number }) {
  const pitch = width / cells.length
  const thick = thicknessOf(pitch)
  return cells.map(({ day, level }, i) => (
    <span
      key={day}
      className="dz-uptime-day"
      data-level={level}
      style={
        width > 0
          ? // Whole pixels, or some marks are blurred where a pixel of the screen is as large.
            { left: Math.round(i * pitch + (pitch - thick) / 2), width: thick }
          : { left: percent(i / cells.length) }
      }
    />
  ))
})

interface Row {
  key: string
  name: string
  signal: Signal
  text: string
  cells: readonly Cell[]
  mean: number | null
  counted: number
}

interface ServiceProps {
  id: string
  row: Row
  /** How many of its days are drawn. */
  shown: number
  width: number
  color: Tone | undefined
  live: boolean
  /** The day that is read, when it is in this row. */
  picked: number | null
  onPick: (key: string, day: number | null) => void
  onLeave: (key: string, way: 1 | -1, day: number) => void
  words: UptimeLabels
  write: { share: (share: number) => string; day: Intl.DateTimeFormat; count: Intl.NumberFormat }
}

const Service = memo(function Service(props: ServiceProps) {
  const { id, row, shown, width, color, live, picked, onPick, onLeave, words, write } = props
  const { key, name, signal, text, mean, counted } = row
  const cells = useMemo(() => (shown > 0 ? row.cells.slice(-shown) : row.cells), [row.cells, shown])
  const last = cells.length - 1
  const first = cells[0]?.day ?? 0
  const index = picked === null ? null : Math.min(last, Math.max(0, picked - first))
  const dateOf = ({ day }: Cell) => write.day.format(toDate(day))
  const kindOf = ({ share, level }: Cell) =>
    share === null ? words[level] : `${write.share(share)}, ${words[level]}`
  const read = (cell: Cell | undefined) =>
    cell ? `${dateOf(cell)}: ${[kindOf(cell), cell.note].filter(Boolean).join('. ')}` : ''
  const cell = index === null ? undefined : cells[index]
  const told: ReadoutRow[] = cell
    ? [
        {
          key: 'level',
          label: words[cell.level],
          text: cell.share === null ? '' : write.share(cell.share),
        },
        ...(cell.note ? [{ key: 'note', label: cell.note, text: '' }] : []),
      ]
    : []
  const bad = row.cells.filter(({ level, note }) => level === 'some' || level === 'much' || note)
  const late = index !== null && index + 0.5 > cells.length / 2
  const at = index === null ? 0 : index / cells.length

  return (
    <li className="dz-uptime-service">
      <div className="dz-uptime-head" data-narrow={(width > 0 && width < NARROW) || undefined}>
        <span id={id} className="dz-uptime-name">
          {name}
        </span>
        <Status signal={signal} color={color}>
          {text}
        </Status>
        <span className="dz-uptime-share">
          {mean === null ? (
            words.none
          ) : (
            <>
              <strong>{write.share(mean)}</strong>{' '}
              {words.counted(write.count.format(counted), counted)}
            </>
          )}
        </span>
      </div>
      {cells.length > 0 ? (
        <div className="dz-uptime-bar">
          <span aria-hidden="true">
            <Marks cells={cells} width={width} />
          </span>
          {live ? (
            <Reader
              labelledBy={id}
              count={cells.length}
              index={index}
              // Today is what most people come for.
              first={last}
              onRead={(next) => onPick(key, next === null ? null : first + next)}
              textOf={(i) => read(cells[i])}
              find={(x, _, box) =>
                Math.min(last, Math.max(0, Math.floor((x / box.width) * cells.length)))
              }
              // The input would take these as a day more or less.
              onKey={({ key: pressed }) => {
                if (pressed !== 'ArrowUp' && pressed !== 'ArrowDown') return false
                onLeave(key, pressed === 'ArrowUp' ? -1 : 1, first + (index ?? last))
                return true
              }}
            >
              {cell ? (
                <span aria-hidden="true">
                  <span
                    className="dz-uptime-cursor"
                    style={{ left: percent(at), width: percent(1 / cells.length) }}
                  />
                  <Readout
                    className="dz-uptime-readout"
                    title={dateOf(cell)}
                    rows={told}
                    side={late ? 'end' : 'start'}
                    distance={percent(late ? 1 - at - 1 / cells.length : at)}
                    style={{ top: '100%' }}
                  />
                </span>
              ) : null}
            </Reader>
          ) : null}
        </div>
      ) : null}
      {bad.length > 0 ? (
        <PlotData>
          <ul aria-label={words.troubleDays}>
            {bad.map((one) => (
              <li key={one.day} suppressHydrationWarning>
                {read(one)}
              </li>
            ))}
          </ul>
        </PlotData>
      ) : null}
    </li>
  )
})

/** Services, what each is now, and how each of its last days was. */
export function Uptime({
  label,
  services,
  period: asked = 90,
  end,
  goodFrom = 1,
  badBelow = 0.95,
  color,
  summaryText = inEnglish,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  labels,
  signalLabels,
  style,
  ...rest
}: UptimeProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const [box, width] = useWidth<HTMLDivElement>()
  const list = useRef<HTMLUListElement>(null)
  const [picked, setPicked] = useState<{ key: string; day: number } | null>(null)
  const period = periodOf(asked)

  // Often written inline, so compared by what is in them.
  const signalsKey = JSON.stringify(signalLabels ?? {})
  const { rows, last } = useMemo(() => {
    const named = { ...SIGNALS, ...(JSON.parse(signalsKey) as SignalLabels) }
    const newest = dayOf(end) ?? newestDay(services.map(({ days }) => days))
    const keys = uniqueKeys(services.map((service) => service.id))
    return {
      last: newest,
      rows: services.map((service, i): Row => {
        const signal = signalAt(service) ?? 'idle'
        const days =
          newest === null
            ? { cells: [], mean: null, counted: 0 }
            : readDays(service.days, newest, period, { goodFrom, badBelow })
        return {
          ...days,
          key: keys[i] ?? service.id,
          name: service.name,
          signal,
          text: service.text ?? named[signal] ?? SIGNALS[signal],
        }
      }),
    }
  }, [services, end, period, goodFrom, badBelow, signalsKey])

  const write = useMemo(
    () => ({
      share: shareWriter(locale),
      count: new Intl.NumberFormat(locale),
      day: new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }),
    }),
    [locale],
  )
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])

  const pick = useCallback(
    (key: string, day: number | null) =>
      setPicked((now) => (day !== null ? { key, day } : now?.key === key ? null : now)),
    [],
  )
  const leave = useCallback(
    (key: string, way: 1 | -1, day: number) => {
      const next = rows.findIndex((row) => row.key === key) + way
      const row = rows[next]
      if (!row) return
      // Before the focus moves, or the other row would begin at its last day.
      flushSync(() => setPicked({ key: row.key, day }))
      list.current?.querySelectorAll<HTMLElement>('.dz-plot-input')[next]?.focus()
    },
    [rows],
  )

  const shown = daysFor(period, width)
  const summary: UptimeSummary = {
    all: rows.length,
    working: rows.filter(({ signal }) => WORKING.has(signal)).length,
    trouble: rows.filter(({ signal }) => TROUBLE.has(signal)).length,
  }
  const together: Signal =
    summary.trouble > 0
      ? rows.every(({ signal }) => signal === 'down' || signal === 'failed')
        ? 'down'
        : 'strained'
      : summary.working === summary.all
        ? 'live'
        : 'idle'
  const count = (days: number) => write.count.format(days)

  return (
    <PlotFigure
      {...rest}
      id={`${id}-label`}
      label={label}
      style={color ? ({ '--dz-uptime-tone': cssColor(color), ...style } as CSSProperties) : style}
      empty={rows.length === 0}
      height={160}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <div role="status" className="dz-uptime-summary">
        <Status signal={together} color={color}>
          {summaryText(summary)}
        </Status>
      </div>
      {last === null ? null : (
        <p className="dz-uptime-period">
          {shown < period ? words.newest(count(shown), count(period)) : words.period(count(period))}
        </p>
      )}
      <div ref={box}>
        <ul ref={list} className="dz-uptime-list" aria-labelledby={`${id}-label`}>
          {rows.map((row, i) => (
            <Service
              key={row.key}
              // Not its own id, which may have a space in it.
              id={`${id}-${i}`}
              row={row}
              shown={shown}
              width={width}
              color={color}
              live={live}
              picked={picked?.key === row.key ? picked.day : null}
              onPick={pick}
              onLeave={leave}
              words={words}
              write={write}
            />
          ))}
        </ul>
      </div>
      {last === null ? null : (
        <>
          <div className="dz-uptime-ends" aria-hidden="true">
            <span suppressHydrationWarning>{write.day.format(toDate(last - shown + 1))}</span>
            <span suppressHydrationWarning>{write.day.format(toDate(last))}</span>
          </div>
          <ul className="dz-uptime-legend">
            {LEVELS.map((level) => (
              <li key={level}>
                <span className="dz-uptime-day" data-level={level} aria-hidden="true" />
                {words[level]}
              </li>
            ))}
          </ul>
        </>
      )}
    </PlotFigure>
  )
}
