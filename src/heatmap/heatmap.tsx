import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  memo,
  type ReactNode,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import './heatmap.css'

export type HeatmapValue = number | null | undefined

export interface HeatmapProps extends Omit<ComponentPropsWithoutRef<'figure'>, 'children'> {
  /** Names the chart. Say what is counted. */
  label: ReactNode
  /** Names of the rows, from the top. */
  rows: readonly string[]
  /** Names of the columns, from the left. */
  columns: readonly string[]
  /**
   * One list for each row. What is not a number is missing, and leaves its place empty. Suits up to
   * about 3,000 places.
   */
  values: readonly (readonly HeatmapValue[])[]
  /** Writes a value. */
  format?: ((value: number) => string) | undefined
  /** The value of the largest mark. Give two charts the same one to compare them. */
  max?: number | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /** Keeps what is shown. */
  loading?: boolean | undefined
  loadingText?: string | undefined
  emptyText?: ReactNode
  /** Said for a missing value. */
  missingText?: string | undefined
  /** Shown while nothing is being pointed at. */
  mostText?: ((place: string, value: string) => string) | undefined
}

interface Spot {
  row: number
  column: number
}

const OFF = { sag: 14, gap: 12 } as const
const BUSY = { strands: 1, every: 60 } as const
/** A narrower column cannot be pressed with a finger, so the table scrolls instead. */
const NARROWEST = 24
/** Width of a character in the names, in pixels. */
const CHARACTER = 7.4
/** Up to this many letters a name is a number or a time, and its neighbours say what is left out. */
const SHORT = 5
const NONE: readonly HeatmapValue[] = []

const finite = (value: HeatmapValue) =>
  typeof value === 'number' && Number.isFinite(value) ? value : null

/** Side of a mark as a share of its place. The area follows the value. */
function shareOf(value: number, low: number, high: number): number {
  if (high <= low) return 0
  return Math.sqrt(Math.min(1, Math.max(0, (value - low) / (high - low))))
}
const markStyle = (share: number) => ({ '--dz-heatmap-share': share.toFixed(3) }) as CSSProperties

/** Two rows may have the same name, so the place is part of the key. */
const keyed = (names: readonly string[]) =>
  names.map((name, place) => ({ name, place, key: `${name} ${place}` }))
type Named = ReturnType<typeof keyed>[number]

interface RowProps {
  row: Named
  columns: readonly Named[]
  values: readonly HeatmapValue[]
  low: number
  high: number
  /** The column being read, when it is in this row. */
  picked: number | null
  read: (value: HeatmapValue) => string
}

const Row = memo(function Row({ row, columns, values, low, high, picked, read }: RowProps) {
  return (
    <tr>
      <th scope="row" data-picked={picked !== null || undefined}>
        {row.name}
      </th>
      {columns.map(({ key, place }) => {
        const value = finite(values[place])
        const share = value === null ? 0 : shareOf(value, low, high)
        return (
          <td
            key={key}
            data-row={row.place}
            data-column={place}
            data-picked={place === picked || undefined}
          >
            {value === null ? null : (
              <span
                className="dz-heatmap-mark"
                data-none={share === 0 || undefined}
                style={markStyle(share)}
              />
            )}
            <span className="dz-hidden">{read(value)}</span>
          </td>
        )
      })}
    </tr>
  )
})

const spotOf = (target: EventTarget): Spot | null => {
  const cell = target instanceof Element ? target.closest<HTMLElement>('[data-column]') : null
  return cell && { row: Number(cell.dataset.row), column: Number(cell.dataset.column) }
}

export function Heatmap({
  label,
  rows,
  columns,
  values,
  format,
  max,
  color,
  loading = false,
  loadingText = 'Loading',
  emptyText = 'Nothing to show',
  missingText = 'no value',
  mostText = (place, value) => `Most: ${place}, ${value}`,
  className,
  style,
  ...rest
}: HeatmapProps) {
  const id = useId()
  const live = useLive()
  const locale = useLocale()
  const [box, width] = useWidth<HTMLDivElement>()
  const input = useRef<HTMLInputElement>(null)
  const [picked, setPicked] = useState<Spot | null>(null)

  const read = useMemo(() => {
    const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 2 })
    return (value: HeatmapValue) => {
      const known = finite(value)
      return known === null ? missingText : (format?.(known) ?? number.format(known))
    }
  }, [locale, format, missingText])

  const { low, high, most } = useMemo(() => {
    let least = 0
    let best: (Spot & { value: number }) | null = null
    values.forEach((line, row) => {
      line.forEach((one, column) => {
        const value = finite(one)
        if (value === null) return
        least = Math.min(least, value)
        if (best === null || value > best.value) best = { row, column, value }
      })
    })
    const found = best as (Spot & { value: number }) | null
    return { low: least, high: finite(max) ?? found?.value ?? 0, most: found }
  }, [values, max])

  const empty = most === null || rows.length === 0 || columns.length === 0
  const inside = (spot: Spot): Spot => ({
    row: Math.min(rows.length - 1, Math.max(0, spot.row)),
    column: Math.min(columns.length - 1, Math.max(0, spot.column)),
  })
  const spot = picked && inside(picked)
  const at = spot ?? { row: 0, column: 0 }

  const side = Math.max(...rows.map((name) => name.length), 0) * CHARACTER + 14
  const room = Math.max(NARROWEST, (width - side) / Math.max(1, columns.length))
  const longest = Math.max(...columns.map((name) => name.length), 0)
  const upright = width > 0 && longest > SHORT && longest * CHARACTER + 6 > room
  const every = upright
    ? 1
    : width > 0
      ? Math.ceil((longest * CHARACTER + 8) / room)
      : Math.ceil(columns.length / 12)

  const places = useMemo(() => keyed(columns), [columns])

  const go = (next: Spot) => {
    const to = inside(next)
    setPicked(to)
    box.current
      ?.querySelector(`[data-row="${to.row}"][data-column="${to.column}"]`)
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }
  // The input would take every arrow as one place along the row.
  const keys = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const { row, column } = at
    const next = {
      ArrowUp: { row: row - 1, column },
      ArrowDown: { row: row + 1, column },
      ArrowLeft: { row, column: column - 1 },
      ArrowRight: { row, column: column + 1 },
      Home: { row, column: 0 },
      End: { row, column: columns.length - 1 },
    }[event.key]
    if (!next) return
    event.preventDefault()
    go(next)
  }

  const placeOf = ({ row, column }: Spot) => `${rows[row]}, ${columns[column]}`
  const readingAt = (one: Spot) => `${placeOf(one)}: ${read(values[one.row]?.[one.column])}`

  return (
    <figure
      {...rest}
      className={className ? `dz-heatmap ${className}` : 'dz-heatmap'}
      style={color ? ({ '--dz-heatmap-tone': cssColor(color), ...style } as CSSProperties) : style}
      aria-labelledby={id}
      aria-busy={loading || undefined}
    >
      <figcaption id={id}>{label}</figcaption>
      {/* A fixed height, so starting to load does not move the rows. */}
      <div className="dz-heatmap-busy">
        {loading ? <Wire signal="busy" options={BUSY} /> : null}
      </div>
      <div ref={box} className="dz-heatmap-box">
        {empty ? (
          loading ? null : (
            <div className="dz-heatmap-empty">
              <Wire signal="open" options={OFF} />
              {emptyText}
            </div>
          )
        ) : (
          <div
            className="dz-heatmap-grid"
            style={
              {
                '--dz-heatmap-side': `${Math.ceil(side)}px`,
                '--dz-heatmap-least': `${columns.length * NARROWEST}px`,
              } as CSSProperties
            }
          >
            <table
              aria-labelledby={id}
              onPointerOver={(event) => {
                const found = spotOf(event.target)
                if (found) setPicked(found)
              }}
              onPointerLeave={() => {
                if (document.activeElement !== input.current) setPicked(null)
              }}
              // A press gives the keyboard this place to go on from. It is read again, because a
              // finger has left before its press arrives.
              onMouseDown={(event) => {
                const found = spotOf(event.target)
                if (!found) return
                event.preventDefault()
                input.current?.focus({ preventScroll: true })
                setPicked(found)
              }}
            >
              <thead>
                <tr>
                  <td />
                  {places.map(({ key, name, place }) => (
                    <th
                      key={key}
                      scope="col"
                      data-upright={upright || undefined}
                      data-picked={place === spot?.column || undefined}
                    >
                      <span className={place % every === 0 ? 'dz-heatmap-name' : 'dz-hidden'}>
                        {name}
                      </span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {keyed(rows).map((row) => (
                  <Row
                    key={row.key}
                    row={row}
                    columns={places}
                    values={values[row.place] ?? NONE}
                    low={low}
                    high={high}
                    picked={spot?.row === row.place ? spot.column : null}
                    read={read}
                  />
                ))}
              </tbody>
            </table>
            {live ? (
              <input
                ref={input}
                type="range"
                className="dz-heatmap-input"
                min={0}
                max={rows.length * columns.length - 1}
                step={1}
                value={at.row * columns.length + at.column}
                aria-labelledby={id}
                aria-valuetext={readingAt(at)}
                onChange={(event) => {
                  const place = event.currentTarget.valueAsNumber
                  go({ row: Math.floor(place / columns.length), column: place % columns.length })
                }}
                onKeyDown={keys}
                onFocus={() => setPicked((now) => now ?? at)}
                onBlur={() => setPicked(null)}
              />
            ) : null}
          </div>
        )}
      </div>
      {empty ? null : (
        <div className="dz-heatmap-foot" aria-hidden="true">
          <span>{spot ? readingAt(spot) : most && mostText(placeOf(most), read(most.value))}</span>
          <span className="dz-heatmap-scale">
            {read(low)}
            {[0, 0.25, 0.5, 0.75, 1].map((step) => (
              <span key={step}>
                <span
                  className="dz-heatmap-mark"
                  data-none={step === 0 || undefined}
                  style={markStyle(Math.sqrt(step))}
                />
              </span>
            ))}
            {read(high)}
          </span>
        </div>
      )}
      <span role="status" className="dz-hidden">
        {loading ? loadingText : null}
      </span>
    </figure>
  )
}
