import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Icon } from '../look/icon'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { Legend, LegendItem, SeriesName, type SignalLabels, wordOf } from '../plot/legend'
import { PlotMark } from '../plot/mark'
import { usePicked } from '../plot/picked'
import { writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import { type BulletRow, type Goal, gapOf, readGoals, sharedNames } from './goals'
import './bullet-chart.css'

export interface BulletLabels {
  /** Heading of the names in the table for assistive technology. */
  goal: string
  value: string
  target: string
  /** Heading of how far the value is from the target. */
  difference: string
  range: string
  met: string
  missed: string
  /** Value and target are the same. */
  on: string
  above: (difference: string) => string
  below: (difference: string) => string
  missing: string
  noTarget: string
  /** The end of a range. */
  upTo: (end: string) => string
  /** The value is outside the scale. */
  beyond: string
}

export interface BulletChartProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. */
  label: ReactNode
  /** One goal each, with a scale and a unit of its own. The first 200 are drawn. */
  rows: readonly BulletRow[]
  /** Writes the numbers of rows without a `format` of their own. */
  format?: ((value: number) => string) | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Under the picture, when there are more rows than are drawn. */
  hiddenText?: ((count: string) => string) | undefined
  /** All other words. */
  labels?: Partial<BulletLabels> | undefined
  signalLabels?: SignalLabels | undefined
}

const ENGLISH: BulletLabels = {
  goal: 'goal',
  value: 'value',
  target: 'target',
  difference: 'difference',
  range: 'range',
  met: 'met',
  missed: 'not met',
  on: 'on target',
  above: (difference) => `${difference} above`,
  below: (difference) => `${difference} below`,
  missing: 'no value',
  noTarget: 'no target',
  upTo: (end) => `to ${end}`,
  beyond: 'beyond the scale',
}

const percent = (share: number) => `${(share * 100).toFixed(3)}%`
const along = (from: number, to: number): CSSProperties => ({
  insetInlineStart: percent(from),
  width: percent(to - from),
})

interface Said {
  value: string
  /** Said when the value is outside the scale. */
  beyond: string
  target: string
  /** Met or not, and how far from the target. Empty when there is nothing to compare. */
  result: string
  range: string
}

function sayGoal(goal: Goal, words: BulletLabels): Said {
  const { value, target, above, met, range, beyond, write } = goal
  const far =
    above === null
      ? ''
      : above === 0
        ? words.on
        : (above > 0 ? words.above : words.below)(write(Math.abs(above)))
  return {
    value: value === null ? words.missing : write(value),
    beyond: beyond === null ? '' : words.beyond,
    target: target === null ? words.noTarget : write(target),
    result: met === null ? '' : `${met ? words.met : words.missed}, ${far}`,
    range: range ?? '',
  }
}

const withBeyond = (said: Said | undefined) =>
  [said?.value, said?.beyond].filter(Boolean).join(', ')

function Track({ goal }: { goal: Goal }) {
  const { spans, bar, beyond, mark, zero, row } = goal
  return (
    <span className="dz-bullet-track">
      {spans.map(({ key, from, to, gap }) => (
        <span
          key={key}
          className="dz-bullet-range"
          style={{ ...along(from, to), '--dz-bullet-gap': `${gap}px` } as CSSProperties}
        />
      ))}
      {zero === null ? null : (
        <span className="dz-bullet-zero" style={{ insetInlineStart: percent(zero) }} />
      )}
      {bar ? (
        <span
          className="dz-bullet-bar"
          data-beyond={beyond ?? undefined}
          style={along(bar.from, bar.to)}
        >
          <PlotMark index={0} series={{ color: row.color, signal: row.signal }} />
        </span>
      ) : null}
      {mark === null ? null : (
        <span className="dz-bullet-target" style={{ insetInlineStart: percent(mark) }} />
      )}
    </span>
  )
}

interface PointsProps {
  id: string
  goals: readonly Goal[]
  said: readonly Said[]
  words: BulletLabels
  signalLabels: SignalLabels | undefined
  list: RefObject<HTMLUListElement | null>
}

/** Reads one row. It has its own state, so that pointing does not render the rows again. */
function Points({ id, goals, said, words, signalLabels, list }: PointsProps) {
  const [index, pick] = usePicked(goals.map(({ key }) => key))
  const [place, setPlace] = useState({ top: 0, height: 0, all: 0 })
  // Rows are as tall as their words, which only the browser knows.
  useLayoutEffect(() => {
    const box = list.current
    const row = index === null ? undefined : box?.children[index]
    if (!box || !(row instanceof HTMLElement)) return
    const now = { top: row.offsetTop, height: row.offsetHeight, all: box.offsetHeight }
    setPlace((old) =>
      old.top === now.top && old.height === now.height && old.all === now.all ? old : now,
    )
  })
  const textOf = (i: number) => {
    const [goal, text] = [goals[i], said[i]]
    if (!goal || !text) return ''
    const target = goal.target === null ? text.target : `${words.target} ${text.target}`
    const value = goal.value === null ? text.value : `${words.value} ${text.value}`
    const state = wordOf(goal.row.signal, signalLabels)
    const parts = [state, value, text.beyond, target, text.result, text.range].filter(Boolean)
    return `${goal.row.label}: ${parts.join(', ')}`
  }
  const rowsOf = (i: number): ReadoutRow[] => {
    const [goal, text] = [goals[i], said[i]]
    if (!goal || !text) return []
    return [
      { key: 'value', label: words.value, text: withBeyond(text) },
      { key: 'target', label: words.target, text: text.target },
      ...(text.result ? [{ key: 'difference', label: words.difference, text: text.result }] : []),
      ...goal.spans.map(({ key, label, end }) => ({
        key: `range ${key}`,
        label,
        text: words.upTo(goal.write(end)),
      })),
    ]
  }
  const late = place.top + place.height / 2 > place.all / 2
  return (
    <Reader
      labelledBy={id}
      count={goals.length}
      index={index}
      onRead={pick}
      textOf={textOf}
      find={(_, y) => {
        const rows = [...(list.current?.children ?? [])]
        const under = rows.findIndex(
          (row) => row instanceof HTMLElement && y < row.offsetTop + row.offsetHeight,
        )
        return under < 0 ? rows.length - 1 : under
      }}
      down
    >
      {index === null ? null : (
        <span aria-hidden="true">
          <span className="dz-bullet-band" style={{ top: place.top, height: place.height }} />
          <Readout
            className="dz-bullet-readout"
            title={goals[index]?.row.label ?? ''}
            rows={rowsOf(index)}
            side="end"
            distance="0px"
            style={late ? { bottom: place.all - place.top } : { top: place.top + place.height }}
          />
        </span>
      )}
    </Reader>
  )
}

/** Values against their targets, one row each. */
export function BulletChart({
  label,
  rows,
  format,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  hiddenText = (count) => `${count} more are not drawn.`,
  labels,
  signalLabels,
  ...rest
}: BulletChartProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const list = useRef<HTMLUListElement>(null)
  const words = { ...ENGLISH, ...labels }
  const goals = readGoals(rows, locale, format)
  const said = goals.map((goal) => sayGoal(goal, words))
  const names = sharedNames(goals)
  const hidden = rows.length - goals.length

  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={goals.length === 0}
      height={180}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
    >
      <Legend>
        <LegendItem index={0}>{words.value}</LegendItem>
        <li>
          <span className="dz-plot-swatch dz-bullet-swatch" data-target="" />
          {words.target}
        </li>
        {names.map((name, i) => (
          <li key={name}>
            <span
              className="dz-plot-swatch dz-bullet-swatch"
              style={{ '--dz-bullet-gap': `${gapOf(i, names.length)}px` } as CSSProperties}
            />
            {name}
          </li>
        ))}
      </Legend>
      <div className="dz-bullet">
        <ul ref={list} className="dz-bullet-rows" aria-hidden="true">
          {goals.map((goal, i) => {
            const { key, row, met, target } = goal
            const text = said[i]
            return (
              <li key={key} className="dz-bullet-row">
                <span className="dz-bullet-head">
                  <span className="dz-bullet-name">
                    <SeriesName series={row} labels={signalLabels} />
                  </span>
                  <span className="dz-bullet-value">{text?.value}</span>
                </span>
                <Track goal={goal} />
                <span className="dz-bullet-words">
                  <span>
                    {target === null ? null : `${words.target} `}
                    {text?.target}
                  </span>
                  {met === null ? null : (
                    <span className="dz-bullet-result" data-met={met}>
                      <Icon name={met ? 'check' : 'minus'} />
                      <span>{text?.result}</span>
                    </span>
                  )}
                  {text?.range ? <span>{text.range}</span> : null}
                  {text?.beyond ? <span>{text.beyond}</span> : null}
                </span>
              </li>
            )
          })}
        </ul>
        {live ? (
          <Points
            id={id}
            goals={goals}
            said={said}
            words={words}
            signalLabels={signalLabels}
            list={list}
          />
        ) : null}
      </div>
      {hidden > 0 ? <p className="dz-bullet-note">{hiddenText(writer(locale)(hidden))}</p> : null}
      <PlotData>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{words.goal}</th>
              <th scope="col">{words.value}</th>
              <th scope="col">{words.target}</th>
              <th scope="col">{words.difference}</th>
              <th scope="col">{words.range}</th>
            </tr>
          </thead>
          <tbody>
            {goals.map(({ key, row }, i) => (
              <tr key={key}>
                <th scope="row">
                  <SeriesName series={row} labels={signalLabels} />
                </th>
                <td>{withBeyond(said[i])}</td>
                <td>{said[i]?.target}</td>
                <td>{said[i]?.result}</td>
                <td>{said[i]?.range}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PlotData>
    </PlotFigure>
  )
}
