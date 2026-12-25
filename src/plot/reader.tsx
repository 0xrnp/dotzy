import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
  useImperativeHandle,
  useRef,
} from 'react'
import './plot.css'

export interface ReaderProps {
  /** Id of what names the chart. */
  labelledBy: string
  /** How many things there are to read, one after the other. */
  count: number
  index: number | null
  onRead: (index: number | null) => void
  /** Told as well when the keyboard moved it, to bring it into view. */
  onStep?: ((index: number) => void) | undefined
  /** Said for one of them. */
  textOf: (index: number) => string
  /** Which of them is at a place, given in pixels from the top left corner. `null` between them. */
  find: (x: number, y: number, box: DOMRect) => number | null
  /** Where the keyboard starts. */
  first?: number | undefined
  onPress?: ((index: number) => void) | undefined
  /** Returns true for a key that it took. */
  onKey?: ((event: KeyboardEvent) => boolean) | undefined
  /** To give it the focus. */
  ref?: Ref<HTMLInputElement> | undefined
  children?: ReactNode
}

/**
 * Lies over a picture and reads it out, one part at a time. The keyboard, and what a screen reader
 * says, come from a range input.
 */
export function Reader({
  labelledBy,
  count,
  index,
  onRead,
  onStep,
  textOf,
  find,
  first = 0,
  onPress,
  onKey,
  ref,
  children,
}: ReaderProps) {
  const input = useRef<HTMLInputElement>(null)
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(
    ref,
    () => input.current,
    [],
  )
  const shown = Math.min(count - 1, Math.max(0, index ?? first))
  const at = (event: { clientX: number; clientY: number; currentTarget: Element }) => {
    const box = event.currentTarget.getBoundingClientRect()
    return box.width > 0 ? find(event.clientX - box.left, event.clientY - box.top, box) : null
  }
  const point = (event: PointerEvent) => onRead(at(event))
  return (
    // A label, because a press anywhere in it is a press on the input.
    <label
      className="dz-plot-reader"
      onPointerMove={point}
      onPointerDown={point}
      onPointerLeave={() => {
        if (document.activeElement !== input.current) onRead(null)
      }}
      // A press gives the keyboard this place to go on from. The default would take focus away.
      onMouseDown={(event) => {
        event.preventDefault()
        input.current?.focus({ preventScroll: true })
      }}
      onClick={(event) => {
        // The label sends a second click to its input.
        event.preventDefault()
        const found = at(event)
        if (found !== null) onPress?.(found)
      }}
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return
        const enters = event.key === 'Enter' && onPress !== undefined
        if (onKey?.(event) || enters) event.preventDefault()
        if (enters) onPress(shown)
      }}
    >
      <input
        ref={input}
        type="range"
        className="dz-plot-input"
        min={0}
        max={count - 1}
        step={1}
        value={shown}
        aria-labelledby={labelledBy}
        aria-valuetext={textOf(shown)}
        onChange={(event) => {
          const next = event.currentTarget.valueAsNumber
          onRead(next)
          onStep?.(next)
        }}
        onFocus={() => {
          if (index === null) onRead(shown)
        }}
        onBlur={() => onRead(null)}
      />
      {children}
    </label>
  )
}

export interface ReadoutRow {
  key: string
  label: string
  text: string
  signal?: string | undefined
}

/** The box with values beside the place that is read. */
export function Readout({
  title,
  rows,
  className,
  style,
}: {
  title: string
  rows: readonly ReadoutRow[]
  className?: string | undefined
  style?: React.CSSProperties | undefined
}) {
  return (
    <span
      className={className ? `dz-plot-readout ${className}` : 'dz-plot-readout'}
      style={style}
      aria-hidden="true"
    >
      <span className="dz-plot-readout-title">{title}</span>
      {rows.map(({ key, label, text, signal }) => (
        <span key={key} className="dz-plot-readout-row" data-signal={signal}>
          <span>{label}</span>
          <span>{text}</span>
        </span>
      ))}
    </span>
  )
}
