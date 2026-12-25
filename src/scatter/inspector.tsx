import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { useDotzy } from '../look/provider'
import { Leads, PAD, scaleFor, widthOf } from './cloud'
import { beyond, closest, type ScatterPoint } from './points'

export interface Reading {
  title: string | null
  rows: readonly { label: string; text: string }[]
}

interface InspectorProps {
  points: readonly ScatterPoint[]
  /** The plot, in pixels. */
  width: number
  height: number
  labelledBy: string
  only: number | null
  read: (point: ScatterPoint) => Reading
  /** The mark of a point's group, for the box with its values. */
  markOf: (point: ScatterPoint) => ReactNode
}

/** How far from a point the pointer still finds it, in pixels. A finger is less exact. */
const NEAR = { mouse: 28, touch: 44 }

/**
 * Reads one point out. It has its own state, so moving the pointer does not render the chart again.
 * The keyboard, and what a screen reader says, come from a range input over the points in order.
 */
export function Inspector({
  points,
  width,
  height,
  labelledBy,
  only,
  read,
  markOf,
}: InspectorProps) {
  const [picked, setPicked] = useState<ScatterPoint | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const leads = useRef<Leads | null>(null)
  const { motion, revision } = useDotzy()
  const first = useRef(motion)
  const touches = useRef(false)

  const last = points.length - 1
  const inReach = (i: number) => only === null || points[i]?.group === only
  const start = points.findIndex((_, i) => inReach(i))
  // With other data it is another object, at another place.
  const same = picked ? points.indexOf(picked) : -1
  const now = same < 0 && picked ? points.findIndex(({ key }) => key === picked.key) : same
  const index = now >= 0 && inReach(now) ? now : null
  const shown = points[index ?? Math.max(0, start)]
  const point = index === null ? undefined : shown
  const x = point?.at[0]
  const y = point?.at[1]

  useEffect(() => {
    if (!canvas.current) return
    const made = new Leads(canvas.current, first.current)
    leads.current = made
    return () => {
      made.destroy()
      leads.current = null
    }
  }, [])
  useEffect(() => leads.current?.adapt(motion, revision), [motion, revision])
  useEffect(() => {
    leads.current?.lead(x === undefined || y === undefined ? null : [x, y])
  }, [x, y])

  if (!shown) return null

  const pick = (i: number | null) => setPicked(i === null ? null : (points[i] ?? null))
  const find = (event: PointerEvent | MouseEvent) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0) return
    // The press after a tap says that it comes from a mouse, and has to find what the finger found.
    if ('pointerType' in event) touches.current = event.pointerType === 'touch'
    const near = touches.current ? NEAR.touch : NEAR.mouse
    const place = [event.clientX - box.left, event.clientY - box.top] as const
    pick(closest(points, place, [box.width, box.height], near, only))
  }
  const keys = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const from = index ?? Math.max(0, start)
    let next: number | null = null
    if (event.key === 'ArrowUp') next = beyond(points, from, -1, only)
    else if (event.key === 'ArrowDown') next = beyond(points, from, 1, only)
    else if (event.key === 'ArrowLeft')
      next = points.findLastIndex((_, i) => i < from && inReach(i))
    else if (event.key === 'ArrowRight') next = points.findIndex((_, i) => i > from && inReach(i))
    else return
    event.preventDefault()
    if (next !== null && next >= 0) pick(next)
  }

  const { title, rows } = read(shown)
  const words = rows.map(({ label, text }) => `${label} ${text}`).join(', ')
  return (
    // A label, because a press anywhere in it is a press on the input.
    <label
      className="dz-scatter-inspect"
      onPointerMove={find}
      onPointerDown={find}
      onPointerLeave={() => {
        if (document.activeElement !== input.current) setPicked(null)
      }}
      // A press gives the keyboard this place to go on from. The default would take focus away.
      // It is read again, because a finger has left before its press arrives.
      onMouseDown={(event) => {
        event.preventDefault()
        input.current?.focus({ preventScroll: true })
        find(event)
      }}
    >
      <input
        ref={input}
        type="range"
        className="dz-scatter-input"
        min={0}
        max={last}
        step={1}
        value={index ?? Math.max(0, start)}
        aria-labelledby={labelledBy}
        aria-valuetext={title === null ? words : `${title}: ${words}`}
        onChange={(event) => {
          const asked = event.currentTarget.valueAsNumber
          const next = points.findIndex((_, i) => i >= asked && inReach(i))
          pick(next < 0 ? points.findLastIndex((_, i) => inReach(i)) : next)
        }}
        onKeyDown={keys}
        onFocus={() => setPicked((now) => now ?? points[Math.max(0, start)] ?? null)}
        onBlur={() => setPicked(null)}
      />
      <span className="dz-scatter-canvas" style={{ inset: -PAD }} aria-hidden="true">
        <canvas ref={canvas} />
      </span>
      {point ? (
        <span aria-hidden="true">
          <span
            className="dz-scatter-spot"
            style={
              {
                left: `${point.at[0] * 100}%`,
                top: `${point.at[1] * 100}%`,
                '--dz-scatter-width': `${widthOf(point.reach, scaleFor(points.length, width, height)) + 9}px`,
              } as CSSProperties
            }
          />
          <span
            className="dz-scatter-readout"
            style={{
              ...(point.at[0] > 0.5
                ? { right: `${(1 - point.at[0]) * 100}%` }
                : { left: `${point.at[0] * 100}%` }),
              ...(point.at[1] > 0.5
                ? { bottom: `${(1 - point.at[1]) * 100}%` }
                : { top: `${point.at[1] * 100}%` }),
            }}
          >
            {title === null ? null : (
              <span className="dz-scatter-title">
                {markOf(point)}
                {title}
              </span>
            )}
            {rows.map(({ label, text }) => (
              <span key={label} className="dz-scatter-row">
                <span>{label}</span>
                <span>{text}</span>
              </span>
            ))}
          </span>
        </span>
      ) : null}
    </label>
  )
}
