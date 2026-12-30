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
import { groupsFor, MOST } from '../box-plot/boxes'
import { PAD, type Whisker, Whiskers, type WhiskersFrame } from '../box-plot/whiskers'
import { decimals } from '../chart/scale'
import { useLater, useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { inDevelopment } from '../look/dev'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { Legend, LegendItem } from '../plot/legend'
import { PlotMark } from '../plot/mark'
import { usePicked } from '../plot/picked'
import { shortWriter, writer } from '../plot/read'
import { Reader, Readout, type ReadoutRow } from '../plot/reader'
import {
  readSteps,
  type Step,
  type StepKind,
  type WaterfallModel,
  type WaterfallRow,
} from './steps'
import './waterfall.css'

export interface WaterfallLabels {
  /** What a step adds or takes away. */
  change: string
  /** What is there after a step. */
  sum: string
  /** Names the bars in the legend. */
  up: string
  down: string
  total: string
  /** Heading of the names in the table for assistive technology. */
  step: string
}

export interface WaterfallProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is counted, and in what. */
  label: ReactNode
  /**
   * The start, the steps and the sums, in order. A `total` is worked out, and one that has another
   * `value` is warned about in development. The first 200 are drawn at most, and fewer where they
   * would be too thin to read.
   */
  rows: readonly WaterfallRow[]
  /** Bars that lie down, with room for long names. */
  horizontal?: boolean | undefined
  /** Writes a value. A step up gets a plus in front of it. */
  format?: ((value: number) => string) | undefined
  /** Height of the plot in pixels. Bars that lie down take what they need when left out. */
  height?: number | undefined
  /** The colour of the totals: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Colour of the steps up, which are hollow. */
  upColor?: Tone | undefined
  /** Colour of the steps down, which are lines of dots. */
  downColor?: Tone | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a step without a number. The sum goes on as if it were nothing. */
  missingText?: string | undefined
  /** Under the picture, when there are more rows than are drawn. */
  hiddenText?: ((count: string) => string) | undefined
  labels?: Partial<WaterfallLabels> | undefined
}

const LABELS: WaterfallLabels = {
  change: 'change',
  sum: 'so far',
  up: 'up',
  down: 'down',
  total: 'total',
  step: 'Step',
}

/** Width of a character in the names, in pixels. Generous, so that they never touch. */
const CHARACTER = 8
/** Share of its room that a bar takes, and the most it takes in pixels. The same as in the CSS. */
const SHARE = 0.64
const THICKEST = 72
/** Height of a bar that lies down, with the room around it. */
const EACH = 40
/** Room for a name that stands upright, in pixels. */
const UPRIGHT = 18
/** Under this width, in pixels, the numbers of a step have no room beside it. */
const NARROW = 480
const percent = (share: number) => `${(share * 100).toFixed(3)}%`

/** The dots of each kind. A total has an edge as well. */
const LOOKS: Record<StepKind, number> = { up: 1, down: 2, same: 0, total: 0, missing: 0 }

/** Of its own, because it is not there while there is nothing to show. */
function Drawing({ frame }: { frame: WhiskersFrame }) {
  const { motion, revision } = useDotzy()
  const canvas = useRef<HTMLCanvasElement>(null)
  const wires = useRef<Whiskers | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!canvas.current) return
    const made = new Whiskers(canvas.current, first.current)
    wires.current = made
    return () => {
      made.destroy()
      wires.current = null
    }
  }, [])
  useEffect(() => wires.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => wires.current?.update(frame), [frame])
  return (
    <span className="dz-fall-wires" style={{ inset: -PAD }} aria-hidden="true">
      <canvas ref={canvas} />
    </span>
  )
}

/** From the end of every bar to the start of the next one that has a number. */
function joinsOf({ steps, place }: WaterfallModel, thick: number, horizontal: boolean): Whisker[] {
  const known = steps.flatMap((step, i) => (step.kind === 'missing' ? [] : [{ step, i }]))
  const count = steps.length
  return known.slice(1).map(({ step, i }, k): Whisker => {
    const before = known[k] ?? { step, i }
    const at = place(before.step.sum)
    const from = (before.i + 0.5) / count + thick / 2
    const to = (i + 0.5) / count - thick / 2
    // Lying down, the steps go from the top, and places are counted from the bottom.
    return horizontal
      ? { key: step.key, at, from: 1 - from, to: 1 - to }
      : { key: step.key, at: 1 - at, from, to }
  })
}

interface BarsProps {
  model: WaterfallModel
  horizontal: boolean
  colors: Record<StepKind, Tone | undefined>
  /** Written at every bar, when there is room. */
  texts: readonly string[] | null
}

const Bars = memo(function Bars({ model, horizontal, colors, texts }: BarsProps) {
  const { steps, place } = model
  const band = 1 / steps.length
  return steps.map(({ key, kind, from, to }, i) => {
    if (kind === 'missing') return null
    const [low, high] = [place(Math.min(from, to)), place(Math.max(from, to))]
    const size = percent(high - low)
    return (
      <div
        key={key}
        className="dz-fall-step"
        style={
          horizontal
            ? { top: percent(i * band), height: percent(band) }
            : { left: percent(i * band), width: percent(band) }
        }
      >
        <div className="dz-fall-middle">
          <span
            className="dz-fall-bar"
            data-kind={kind}
            style={{
              color: cssColor(colors[kind] ?? 'accent'),
              ...(horizontal
                ? { insetInlineStart: percent(low), width: size }
                : { bottom: percent(low), height: size }),
            }}
          >
            <PlotMark
              className="dz-fall-mark"
              index={0}
              look={LOOKS[kind]}
              series={{ color: colors[kind] }}
            />
          </span>
          {texts ? (
            <span
              className="dz-fall-text"
              style={horizontal ? { insetInlineStart: percent(high) } : { bottom: percent(high) }}
            >
              {texts[i]}
            </span>
          ) : null}
        </div>
      </div>
    )
  })
})

type Tell = (step: Step) => ReadoutRow[]

interface PointsProps {
  id: string
  steps: readonly Step[]
  horizontal: boolean
  /** Its numbers stand under the picture, which they would hide on a narrow page. */
  under: boolean
  tell: Tell
}

/** Reads one step. It has its own state, so that pointing does not render the bars again. */
function Points({ id, steps, horizontal, under, tell }: PointsProps) {
  const keys = useMemo(() => steps.map(({ key }) => key), [steps])
  const [index, setPicked] = usePicked(keys)
  const last = steps.length - 1
  const band = 1 / Math.max(1, steps.length)
  const at = (index ?? 0) * band
  const late = at + band / 2 > 0.5
  const step = index === null ? undefined : steps[index]
  return (
    <Reader
      labelledBy={id}
      count={steps.length}
      index={index}
      onRead={setPicked}
      textOf={(i) => {
        const one = steps[i]
        if (!one) return ''
        const told = tell(one).map(({ label, text }) => (text ? `${label} ${text}` : label))
        return `${one.label}: ${told.join(', ')}`
      }}
      find={(x, y, box) => {
        const share = horizontal ? y / box.height : x / box.width
        return Math.min(last, Math.max(0, Math.floor(share * steps.length)))
      }}
      down={horizontal}
    >
      {step ? (
        <span aria-hidden="true">
          <span
            className="dz-fall-band"
            style={
              horizontal
                ? { insetInline: 0, top: percent(at), height: percent(band) }
                : { insetBlock: 0, left: percent(at), width: percent(band) }
            }
          />
          <Readout
            className={under ? 'dz-fall-readout dz-fall-under' : 'dz-fall-readout'}
            title={step.label}
            rows={tell(step)}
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
  steps: readonly Step[]
  label: ReactNode
  words: WaterfallLabels
  missingText: string
  sign: (value: number) => string
  write: (value: number) => string
}

const Data = memo(function Data(props: DataProps) {
  const { steps, label, words, missingText, sign, write } = props
  return (
    <table>
      <caption>{label}</caption>
      <thead>
        <tr>
          <th scope="col">{words.step}</th>
          <th scope="col">{words.change}</th>
          <th scope="col">{words.sum}</th>
        </tr>
      </thead>
      <tbody>
        {steps.map(({ key, label: name, kind, change, sum }) => (
          <tr key={key}>
            <th scope="row">{name}</th>
            <td>
              {kind === 'missing' ? missingText : change === null ? words.total : sign(change)}
            </td>
            <td>{write(sum)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
})

/** How a number came about: a start, steps up and down from it, sums in between, and an end. */
export function Waterfall({
  label,
  rows,
  horizontal = false,
  format,
  height: wanted,
  color,
  upColor = 'good',
  downColor = 'ink',
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  hiddenText = (count) => `${count} more are not drawn.`,
  labels,
  ...rest
}: WaterfallProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const [plot, width] = useWidth<HTMLDivElement>()
  const words = useMemo(() => ({ ...LABELS, ...labels }), [labels])

  const fits = horizontal || width === 0 ? MOST : groupsFor(width)
  // Another width reads the rows again only when that changes how much is drawn.
  const most = rows.length > fits ? fits : MOST
  const model = useMemo(() => readSteps(rows, most), [rows, most])
  const later = useLater(model, 300)
  const { steps, ticks, place } = model
  const count = steps.length
  const height = wanted ?? (horizontal && count > 0 ? count * EACH : 240)

  const warning = model.wrong
    .map(({ label: name, given, sum }) => `"${name}" is given as ${given}, and comes to ${sum}`)
    .join('; ')
  useEffect(() => {
    if (warning && inDevelopment()) console.warn(`Waterfall: ${warning}. The sum is drawn.`)
  }, [warning])

  const write = useMemo(
    () => format ?? writer(locale, decimals(ticks) + 2),
    [format, locale, ticks],
  )
  const short = useMemo(
    () => format ?? shortWriter(locale, decimals(ticks) + 2),
    [format, locale, ticks],
  )
  const axis = format ?? shortWriter(locale, decimals(ticks))
  const sign = useMemo(
    () => (value: number) => (value > 0 ? `+${write(value)}` : write(value)),
    [write],
  )
  const tell = useMemo(
    (): Tell =>
      ({ kind, change, sum }) => [
        ...(kind === 'missing'
          ? [{ key: 'missing', label: missingText, text: '' }]
          : change === null
            ? []
            : [{ key: 'change', label: words.change, text: sign(change) }]),
        { key: 'sum', label: kind === 'total' ? words.total : words.sum, text: write(sum) },
      ],
    [write, sign, words, missingText],
  )

  const texts = useMemo(() => {
    const all = steps.map(({ change, sum }) =>
      change === null ? short(sum) : change > 0 ? `+${short(change)}` : short(change),
    )
    const longest = all.reduce((so, text) => Math.max(so, text.length), 0) * CHARACTER
    const room = horizontal ? height / count >= 16 : width === 0 || width / count >= longest
    return room ? { all, longest } : null
  }, [steps, short, horizontal, height, width, count])
  const length = horizontal ? height : width
  const frame = useMemo((): WhiskersFrame => {
    const thick = Math.min(SHARE / count, THICKEST / Math.max(1, length))
    return {
      across: !horizontal,
      color: 'var(--dz-quiet)',
      whiskers: length > 0 ? joinsOf(model, thick, horizontal) : [],
    }
  }, [model, horizontal, length, count])
  const colors = useMemo(
    () => ({ up: upColor, down: downColor, same: 'ink', total: color, missing: undefined }),
    [upColor, downColor, color],
  )

  // Names under the bars must not touch. They break between words, or stand upright when there is no
  // room for that, and only then some go.
  const word = steps.reduce(
    (so, { label: name }) => Math.max(so, ...name.split(/\s+/).map((part) => part.length)),
    0,
  )
  const each = width / Math.max(1, count)
  const upright = !horizontal && word * CHARACTER + 6 > each
  const every = upright ? Math.ceil(UPRIGHT / Math.max(1, each)) : 1
  const widest = ticks.reduce((so, tick) => Math.max(so, axis(tick).length), 0)
  const crowded = horizontal && width > 0 && ticks.length * (widest * CHARACTER + 10) > width
  const at = (value: number): CSSProperties =>
    horizontal ? { insetInlineStart: percent(place(value)) } : { bottom: percent(place(value)) }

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
      <Legend>
        {(['up', 'down', 'total'] as const).map((kind) =>
          steps.some((step) => step.kind === kind) ? (
            <LegendItem key={kind} index={0} look={LOOKS[kind]} series={{ color: colors[kind] }}>
              {words[kind]}
            </LegendItem>
          ) : null,
        )}
      </Legend>
      <div
        className="dz-fall-body"
        data-across={horizontal || undefined}
        data-upright={upright || undefined}
        style={
          {
            '--dz-fall-after': texts && horizontal ? `${texts.longest + 10}px` : '10px',
          } as CSSProperties
        }
      >
        <div className="dz-fall-side" aria-hidden="true" style={{ height }}>
          {horizontal
            ? steps.map((step) => (
                <span key={step.key} className="dz-fall-name" title={step.label}>
                  <span>{step.label}</span>
                </span>
              ))
            : ticks.map((tick) => (
                <span key={tick} className="dz-fall-tick" style={at(tick)}>
                  {axis(tick)}
                </span>
              ))}
        </div>
        <div ref={plot} className="dz-fall-plot" style={{ height }}>
          {ticks.map((tick) => (
            <div
              key={tick}
              className="dz-fall-rule"
              data-zero={tick === 0 || undefined}
              style={at(tick)}
            />
          ))}
          <Drawing frame={frame} />
          <Bars model={model} horizontal={horizontal} colors={colors} texts={texts?.all ?? null} />
          {live ? (
            <Points
              id={id}
              steps={steps}
              horizontal={horizontal}
              under={!horizontal && width < NARROW}
              tell={tell}
            />
          ) : null}
        </div>
        {horizontal ? (
          <div className="dz-fall-foot" aria-hidden="true">
            {ticks.map((tick, i) =>
              crowded && i % 2 === 1 ? null : (
                <span key={tick} style={at(tick)}>
                  {axis(tick)}
                </span>
              ),
            )}
          </div>
        ) : (
          <div
            className="dz-fall-names"
            data-upright={upright || undefined}
            aria-hidden="true"
            style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
          >
            {width === 0
              ? null
              : steps.map(({ key, label: name }, i) =>
                  i % every === 0 ? (
                    <span
                      key={key}
                      title={name}
                      style={{ gridColumn: i + 1, width: percent(every) }}
                    >
                      <span>{name}</span>
                    </span>
                  ) : null,
                )}
          </div>
        )}
      </div>
      {model.hidden > 0 ? (
        <p className="dz-fall-note">{hiddenText(writer(locale, 0)(model.hidden))}</p>
      ) : null}
      <PlotData>
        {later && !later.empty ? (
          <Data
            steps={later.steps}
            label={label}
            words={words}
            missingText={missingText}
            sign={sign}
            write={write}
          />
        ) : null}
      </PlotData>
    </PlotFigure>
  )
}
