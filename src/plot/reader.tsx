import {
  type CSSProperties,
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
  /** They stand under each other, with the first on top, so the arrow that points down goes on. */
  down?: boolean | undefined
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
  down = false,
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
  const goTo = (next: number) => {
    onRead(next)
    onStep?.(next)
  }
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
      // It is read again, because a finger has left before its press arrives.
      onMouseDown={(event) => {
        event.preventDefault()
        input.current?.focus({ preventScroll: true })
        onRead(at(event))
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
        // The input takes up for more, which is further down here.
        const step = down ? { ArrowUp: -1, ArrowDown: 1 }[event.key] : undefined
        if (onKey?.(event) || enters || step) event.preventDefault()
        if (enters) onPress(shown)
        if (step) goTo(Math.min(count - 1, Math.max(0, shown + step)))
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
        onChange={(event) => goTo(event.currentTarget.valueAsNumber)}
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

/**
 * The box with values beside the place that is read. It begins so far from one side of the picture,
 * and never reaches over the other: the room before it gives way first.
 */
export function Readout({
  title,
  rows,
  side,
  distance,
  className,
  style,
}: {
  title: string
  rows: readonly ReadoutRow[]
  /** The side of the picture that the distance is counted from. */
  side: 'start' | 'end'
  /** In CSS, such as `40%`. */
  distance: string
  className?: string | undefined
  /** Where it is from the top or the bottom. */
  style?: CSSProperties | undefined
}) {
  return (
    <span className="dz-plot-readout-room" data-side={side} style={style} aria-hidden="true">
      <span style={{ flex: `0 1 ${distance}` }} />
      <span className={className ? `dz-plot-readout ${className}` : 'dz-plot-readout'}>
        <span className="dz-plot-readout-title">{title}</span>
        {rows.map(({ key, label, text, signal }) => (
          <span key={key} className="dz-plot-readout-row" data-signal={signal}>
            <span>{label}</span>
            <span>{text}</span>
          </span>
        ))}
      </span>
    </span>
  )
}
