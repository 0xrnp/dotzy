import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type PointerEvent,
  type ReactNode,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { SIGNAL_LABELS } from '../chart/marks'
import type { Signal } from '../engine/signal'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { colorOf, type DonutPart, keyed, numberOf, OTHER, readParts, type Slice } from './parts'
import { type Arc, PAD, THICKNESS } from './ring'
import { useRing } from './use-ring'
import './donut.css'

export interface DonutProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is shared out, and in what. */
  label: ReactNode
  /** Drawn in this order, from the top. With more than 6, the smallest go together. */
  parts: readonly DonutPart[]
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** Under the sum in the middle. */
  totalLabel?: string | undefined
  /** Width of the ring in pixels. */
  size?: number | undefined
  /** Keeps what is shown. With nothing to show yet, the ring runs. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a value that is missing. */
  missingText?: string | undefined
  /** Names the small parts together. */
  otherLabel?: ((count: number) => string) | undefined
  /** Headings of the table for assistive technology. */
  headings?: { part: string; value: string; share: string } | undefined
  signalLabels?: Partial<Record<Signal, string>> | undefined
}

const HEADINGS = { part: 'Part', value: 'Value', share: 'Share' }
/** The smallest share that is written out. */
const LEAST = 0.001

const arcOf = (slice: Slice, signal = slice.part?.signal ?? 'idle'): Arc => ({
  key: slice.key,
  from: slice.from,
  to: slice.to,
  look: slice.look,
  signal,
  color: colorOf(slice),
})
const WAITING: readonly Arc[] = [
  { key: 'dw-waiting', from: 0, to: 1, look: 3, signal: 'busy', color: undefined },
]
const EMPTY: readonly Arc[] = [
  { key: 'dw-waiting', from: 0, to: 1, look: OTHER, signal: 'open', color: undefined },
]

/** A short piece of the ring, for the list beside it. */
function Swatch({ slice }: { slice: Slice }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const { look, part } = slice
  const color = colorOf(slice)
  const signal = part?.signal ?? 'idle'
  const arcs = useMemo<readonly Arc[]>(
    () => [
      {
        key: 'swatch',
        from: 0,
        to: 1,
        look,
        // Traffic does not fit in it.
        signal: signal === 'live' || signal === 'busy' ? 'idle' : signal,
        color,
      },
    ],
    [look, signal, color],
  )
  useRing(canvas, arcs, null, true)
  return (
    <span className="dw-donut-swatch">
      <canvas ref={canvas} />
    </span>
  )
}

export function Donut({
  label,
  parts,
  format,
  totalLabel = 'in all',
  size = 200,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  otherLabel = (count) => `${count} others`,
  headings = HEADINGS,
  signalLabels,
  className,
  ...rest
}: DonutProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<string | null>(null)

  const { slices, total } = readParts(parts, otherLabel)
  const empty = total === 0
  const words = { ...SIGNAL_LABELS, ...signalLabels }
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 1 })
  const read = format ?? ((value: number) => number.format(value))
  const shareOf = (value: number) => {
    const share = empty ? 0 : value / total
    return share > 0 && share < LEAST ? `< ${percent.format(LEAST)}` : percent.format(share)
  }
  const wordOf = (part: DonutPart | null) =>
    part?.signal && part.signal !== 'idle' ? words[part.signal] : undefined

  const found = slices.findIndex(({ key }) => key === picked)
  const slice = slices[found]

  // The list of parts is usually written inline, so the arcs are compared by what is in them.
  const key = JSON.stringify(slices.map((one) => arcOf(one, loading ? 'busy' : undefined)))
  const arcs = useMemo<readonly Arc[]>(
    () => (empty ? (loading ? WAITING : EMPTY) : (JSON.parse(key) as Arc[])),
    [key, empty, loading],
  )
  useRing(canvas, arcs, slice?.key ?? null)

  const point = (event: PointerEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    const x = event.clientX - box.left - box.width / 2
    const y = event.clientY - box.top - box.height / 2
    const far = box.width / 2 - Math.hypot(x, y)
    const turn = (Math.atan2(y, x) / (Math.PI * 2) + 1.25) % 1
    const hit = far > -PAD && far < THICKNESS + 2 * PAD
    setPicked((hit && slices.find(({ to }) => turn <= to)?.key) || null)
  }

  const shown = slice ?? slices[0]
  const sum = read(slice?.value ?? total)
  return (
    <figure
      {...rest}
      className={className ? `dw-donut ${className}` : 'dw-donut'}
      aria-labelledby={id}
      aria-busy={loading || undefined}
    >
      <figcaption id={id}>{label}</figcaption>
      <div className="dw-donut-body">
        <div className="dw-donut-ring" style={{ '--dw-donut-size': `${size}px` } as CSSProperties}>
          <span className="dw-donut-canvas" style={{ inset: -PAD }} aria-hidden="true">
            <canvas ref={canvas} />
          </span>
          <div
            className="dw-donut-middle"
            style={{ inset: THICKNESS + PAD }}
            aria-hidden={empty ? undefined : true}
          >
            {empty ? (
              loading ? null : (
                <span className="dw-donut-note">{emptyText}</span>
              )
            ) : (
              <>
                <span
                  className="dw-donut-sum"
                  style={{ '--dw-donut-letters': sum.length } as CSSProperties}
                >
                  {sum}
                </span>
                <span className="dw-donut-note">
                  {slice ? `${slice.label}, ${shareOf(slice.value)}` : totalLabel}
                </span>
              </>
            )}
          </div>
          {live && shown && !empty ? (
            // A label, because a press anywhere in it is a press on the input.
            <label
              className="dw-donut-inspect"
              onPointerMove={point}
              onPointerDown={point}
              onPointerLeave={() => {
                if (document.activeElement !== input.current) setPicked(null)
              }}
              // A press gives the keyboard this place to go on from. The default would take focus away.
              onMouseDown={(event) => {
                event.preventDefault()
                input.current?.focus({ preventScroll: true })
              }}
            >
              <input
                ref={input}
                type="range"
                className="dw-donut-input"
                min={0}
                max={slices.length - 1}
                step={1}
                value={Math.max(0, found)}
                aria-labelledby={id}
                aria-valuetext={`${shown.label}: ${read(shown.value)}, ${shareOf(shown.value)}`}
                onChange={(event) =>
                  setPicked(slices[event.currentTarget.valueAsNumber]?.key ?? null)
                }
                onFocus={() => setPicked((now) => now ?? slices[0]?.key ?? null)}
                onBlur={() => setPicked(null)}
              />
            </label>
          ) : null}
        </div>
        {empty ? null : (
          // The table below says the same, and what the small parts are.
          <ul className="dw-donut-list" aria-hidden="true" onPointerLeave={() => setPicked(null)}>
            {slices.map((one) => (
              <li
                key={one.key}
                data-picked={one === slice || undefined}
                data-signal={one.part?.signal}
                onPointerEnter={() => setPicked(one.key)}
              >
                <Swatch slice={one} />
                <span className="dw-donut-name">
                  {one.label}
                  {wordOf(one.part) ? (
                    <span className="dw-donut-word"> {wordOf(one.part)}</span>
                  ) : null}
                </span>
                <span className="dw-donut-value">{read(one.value)}</span>
                <span className="dw-donut-share">{shareOf(one.value)}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {empty ? null : (
        <div className="dw-hidden">
          <table>
            <caption>{label}</caption>
            <thead>
              <tr>
                <th scope="col">{headings.part}</th>
                <th scope="col">{headings.value}</th>
                <th scope="col">{headings.share}</th>
              </tr>
            </thead>
            <tbody>
              {keyed(parts).map(({ part, key: own }) => {
                const value = numberOf(part)
                const word = wordOf(part)
                return (
                  <tr key={own}>
                    <th scope="row">{word ? `${part.label}: ${word}` : part.label}</th>
                    <td>{value === null ? missingText : read(value)}</td>
                    <td>{value === null ? '' : shareOf(value)}</td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">{totalLabel}</th>
                <td>{read(total)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <span role="status" className="dw-hidden">
        {loading ? loadingText : null}
      </span>
    </figure>
  )
}
