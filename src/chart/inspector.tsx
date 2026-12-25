import { type MouseEvent, useEffect, useRef } from 'react'
import { usePicked } from '../plot/picked'
import { markOf } from './marks'
import { type ChartModel, nearest } from './model'
import type { ChartX } from './scale'

export interface InspectorProps {
  model: ChartModel
  labelledBy: string
  format: (value: number) => string
  formatX: (value: ChartX) => string
  missingText: string
  bars: boolean
  /** Told the place along x being read, or `null`. */
  onInspect: (at: number | null) => void
}

/**
 * Reads values out at one place along x. It has its own state, so moving the pointer does not
 * render the chart again. The keyboard, and what a screen reader says, come from a range input.
 */
export function Inspector({
  model,
  labelledBy,
  format,
  formatX,
  missingText,
  bars,
  onInspect,
}: InspectorProps) {
  const [index, setPicked] = usePicked(model.keys)
  const input = useRef<HTMLInputElement>(null)
  const last = model.values.length - 1
  const at = index === null ? null : (model.places[index] ?? null)
  const shown = index ?? last
  const x = model.values[shown]
  const readings = model.columns.map(({ series, numbers, points }) => {
    const value = numbers[shown] ?? null
    return {
      series,
      point: points[shown],
      text: value === null ? missingText : format(value),
    }
  })

  useEffect(() => onInspect(at), [at, onInspect])

  const point = (event: MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width > 0) setPicked(nearest(model.places, (event.clientX - box.left) / box.width))
  }

  if (x === undefined) return null
  // A label, because a press anywhere in it is a press on the input.
  return (
    <label
      className="dz-chart-inspect"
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
        className="dz-chart-input"
        min={0}
        max={last}
        step={1}
        value={shown}
        aria-labelledby={labelledBy}
        aria-valuetext={`${formatX(x)}: ${readings
          .map(({ series, text }) => `${series.label} ${text}`)
          .join(', ')}`}
        onChange={(event) => setPicked(event.currentTarget.valueAsNumber)}
        onFocus={() => setPicked(shown)}
        onBlur={() => setPicked(null)}
      />
      {at === null ? null : (
        <span aria-hidden="true">
          <span
            className="dz-chart-cursor"
            style={
              bars
                ? { left: `${(at - model.band / 2) * 100}%`, width: `${model.band * 100}%` }
                : { left: `${at * 100}%` }
            }
            data-band={bars || undefined}
          />
          {bars
            ? null
            : readings.map(({ series, point: place }, i) =>
                place ? (
                  <span
                    key={series.key}
                    className="dz-chart-node"
                    data-mark={markOf(i)}
                    data-signal={series.signal}
                    style={{ left: `${at * 100}%`, top: `${place[1] * 100}%` }}
                  />
                ) : null,
              )}
          <span
            className="dz-chart-readout"
            style={
              at > 0.5
                ? { right: `${(1 - at + model.band / 2) * 100}%` }
                : { left: `${(at + model.band / 2) * 100}%` }
            }
          >
            <span className="dz-chart-readout-x">{formatX(x)}</span>
            {readings.map(({ series, text }) => (
              <span key={series.key} className="dz-chart-readout-row" data-signal={series.signal}>
                <span>{series.label}</span>
                <span>{text}</span>
              </span>
            ))}
          </span>
        </span>
      )}
    </label>
  )
}
