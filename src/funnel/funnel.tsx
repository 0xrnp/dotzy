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
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { PlotData, PlotFigure } from '../plot/figure'
import { usePicked } from '../plot/picked'
import { shareWriter, writer } from '../plot/read'
import { Reader } from '../plot/reader'
import { BETWEEN, Rain, STEP } from './rain'
import { type FunnelStep, readSteps, type StepModel } from './steps'
import './funnel.css'

export interface FunnelLabels {
  /** Beside the way from one step to the next. */
  goOn: (share: string) => string
  lost: (share: string) => string
  /** For a step that is larger than the one before. */
  joined: (share: string) => string
  /** Said for a step that is read. */
  ofFirst: (share: string) => string
  ofBefore: (share: string) => string
  /** Headings of the table for assistive technology. */
  step: string
  value: string
  first: string
  before: string
}

export interface FunnelProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say who goes through it, and how long it was counted. */
  label: ReactNode
  /** From the first to the last. */
  steps: readonly FunnelStep[]
  /** Dots rain through the steps, and those that do not go on fall out. */
  live?: boolean | undefined
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Colour of the dots: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Keeps what is shown. With nothing to show yet, a wire runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a missing value. */
  missingText?: string | undefined
  /** Name the button that stops the dots and lets them go on. */
  pauseLabel?: string | undefined
  playLabel?: string | undefined
  labels?: Partial<FunnelLabels> | undefined
}

const LABELS: FunnelLabels = {
  goOn: (share) => `${share} go on`,
  lost: (share) => `${share} lost`,
  joined: (share) => `${share} more`,
  ofFirst: (share) => `${share} of the first step`,
  ofBefore: (share) => `${share} of the step before`,
  step: 'Step',
  value: 'Value',
  first: 'Of the first step',
  before: 'Of the step before',
}

const percent = (share: number) => `${(share * 100).toFixed(2)}%`

/** The way from one width to the next, as an area to fill. */
const slope = (from: number, to: number) => {
  const side = (wide: number, right: boolean) => percent(right ? (1 + wide) / 2 : (1 - wide) / 2)
  return `polygon(${side(from, false)} 0, ${side(from, true)} 0, ${side(to, true)} 100%, ${side(to, false)} 100%)`
}

function useRain(wide: readonly number[], color: Tone, runs: boolean) {
  const { motion, revision } = useDotzy()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const rain = useRef<Rain | null>(null)
  const first = useRef(motion)
  first.current = motion
  useEffect(() => {
    if (!box.current || !canvas.current) return
    const made = new Rain(canvas.current, box.current, first.current)
    rain.current = made
    return () => {
      made.destroy()
      rain.current = null
    }
  }, [])
  useEffect(() => rain.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => rain.current?.update(wide, color, runs), [wide, color, runs])
  return { box, canvas }
}

interface PictureProps {
  id: string
  steps: readonly StepModel[]
  color: Tone | undefined
  runs: boolean
  flows: boolean
  words: FunnelLabels
  read: (value: number | null) => string
  share: (share: number) => string
}

function Picture({ id, steps, color, runs, flows, words, read, share }: PictureProps) {
  const live = useLive()
  const keys = useMemo(() => steps.map(({ key }) => key), [steps])
  const [index, setPicked] = usePicked(keys)
  const wide = useMemo(() => steps.map((step) => step.wide), [steps])
  const { box, canvas } = useRain(wide, color ?? 'live', runs)
  const textOf = (i: number, seen = false) => {
    const { label, value, ofFirst, ofBefore } = steps[i] ?? { label: '', value: null }
    return [
      // The value is seen already, beside the step.
      seen && ofFirst != null ? '' : `${label}: ${read(value)}`,
      ofFirst == null ? '' : words.ofFirst(share(ofFirst)),
      // For the second step both are the same.
      ofBefore == null || i < 2 ? '' : words.ofBefore(share(ofBefore)),
    ]
      .filter(Boolean)
      .join(', ')
  }
  const row = STEP + BETWEEN
  return (
    <>
      <div
        className="dz-funnel-body"
        data-flows={flows || undefined}
        style={
          {
            '--dz-funnel-step': `${STEP}px`,
            '--dz-funnel-between': `${BETWEEN}px`,
            ...(color ? { '--dz-funnel-tone': cssColor(color) } : {}),
          } as CSSProperties
        }
      >
        {/* The table below says the same. */}
        {steps.map(({ key, label, value, wide: here }, i) => {
          const next = steps[i + 1]
          const back = (index !== null && index !== i) || undefined
          const on = next?.ofBefore
          return (
            <div key={key} className="dz-funnel-row" style={{ gridRow: i + 1 }} aria-hidden="true">
              <span className="dz-funnel-name" data-back={back} title={label}>
                <span>{label}</span>
              </span>
              <span className="dz-funnel-track">
                <span
                  className="dz-funnel-bar"
                  data-missing={value === null || undefined}
                  data-back={back}
                  style={{ width: percent(here) }}
                />
              </span>
              <span className="dz-funnel-value" data-back={back}>
                {read(value)}
              </span>
              {next ? (
                <>
                  <span className="dz-funnel-on" data-back={(back && index !== i + 1) || undefined}>
                    {on == null || on > 1 ? null : words.goOn(share(on))}
                  </span>
                  <span
                    className="dz-funnel-slope"
                    style={{ clipPath: slope(here, next.wide) }}
                    data-back={back}
                  />
                  <span
                    className="dz-funnel-lost"
                    data-back={(back && index !== i + 1) || undefined}
                  >
                    {on == null || on === 1
                      ? null
                      : on > 1
                        ? words.joined(share(on - 1))
                        : words.lost(share(1 - on))}
                  </span>
                </>
              ) : null}
            </div>
          )
        })}
        <div
          ref={box}
          className="dz-funnel-rain"
          style={{ gridRow: `1 / span ${steps.length}` }}
          aria-hidden="true"
        >
          <canvas ref={canvas} />
        </div>
        {live ? (
          <Reader
            labelledBy={id}
            count={steps.length}
            index={index}
            onRead={setPicked}
            textOf={(i) => textOf(i)}
            find={(_, y) =>
              Math.min(steps.length - 1, Math.max(0, Math.floor((y + BETWEEN / 2) / row)))
            }
          />
        ) : null}
      </div>
      <p className="dz-funnel-foot" aria-hidden="true">
        {textOf(index ?? steps.length - 1, true)}
      </p>
    </>
  )
}

/** Steps that fewer and fewer get through, with the share that goes on and the share that is lost. */
export function Funnel({
  label,
  steps,
  live = false,
  format,
  color,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  pauseLabel = 'Pause',
  playLabel = 'Play',
  labels,
  ...rest
}: FunnelProps) {
  const id = useId()
  const locale = useLocale()
  const { motion } = useDotzy()
  const scripts = useLive()
  const [paused, setPaused] = useState(false)
  // The list is usually written inline, so it is compared by what is in it.
  const key = JSON.stringify(
    steps.map((step) => ({
      key: step.key,
      label: step.label,
      value: Number.isFinite(step.value) ? step.value : null,
    })),
  )
  const model = useMemo(() => readSteps(JSON.parse(key) as FunnelStep[]), [key])
  const words = { ...LABELS, ...labels }
  const number = useMemo(() => writer(locale), [locale])
  const share = useMemo(() => shareWriter(locale), [locale])
  const read = (value: number | null) =>
    value === null ? missingText : (format?.(value) ?? number(value))
  const flows = live && !model.empty && motion === 'lively'
  const count = model.steps.length
  return (
    <PlotFigure
      {...rest}
      id={id}
      label={label}
      empty={model.empty}
      height={Math.max(180, count * (STEP + BETWEEN) - BETWEEN)}
      loading={loading}
      loadingText={loadingText}
      emptyText={emptyText}
      turn={
        flows && scripts
          ? {
              paused,
              label: paused ? playLabel : pauseLabel,
              onPress: () => setPaused(!paused),
            }
          : null
      }
    >
      <Picture
        id={id}
        steps={model.steps}
        color={color}
        runs={flows && !paused}
        flows={flows && scripts}
        words={words}
        read={read}
        share={share}
      />
      <PlotData>
        <table>
          <caption>{label}</caption>
          <thead>
            <tr>
              <th scope="col">{words.step}</th>
              <th scope="col">{words.value}</th>
              <th scope="col">{words.first}</th>
              <th scope="col">{words.before}</th>
            </tr>
          </thead>
          <tbody>
            {model.steps.map((step) => (
              <tr key={step.key}>
                <th scope="row">{step.label}</th>
                <td>{read(step.value)}</td>
                <td>{step.ofFirst === null ? '' : share(step.ofFirst)}</td>
                <td>{step.ofBefore === null ? '' : share(step.ofBefore)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </PlotData>
    </PlotFigure>
  )
}
