import { type ChangeEvent, type KeyboardEvent, type PointerEvent, useRef } from 'react'
import type { Hsv } from './color'

interface PlaneProps {
  color: Hsv
  /** The colour itself, for the mark. */
  css: string
  onPick: (next: Hsv) => void
  saturationLabel: string
  brightnessLabel: string
}

const clamp = (n: number) => Math.min(1, Math.max(0, n))
const percent = (n: number) => Math.round(n * 100)

/**
 * Saturation to the right, brightness upwards, also on a page that reads from right to left. A
 * screen reader finds two sliders in it, and the arrows move both.
 */
export function Plane({ color, css, onPick, saturationLabel, brightnessLabel }: PlaneProps) {
  const [hue, s, v] = color
  const across = useRef<HTMLInputElement>(null)
  const go = (nextS: number, nextV: number) => onPick([hue, clamp(nextS), clamp(nextV)])

  const point = (event: PointerEvent<HTMLElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    if (box.width === 0 || box.height === 0) return
    go((event.clientX - box.x) / box.width, 1 - (event.clientY - box.y) / box.height)
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const step = event.shiftKey ? 0.1 : 0.01
    const moves: Record<string, readonly [number, number]> = {
      ArrowRight: [s + step, v],
      ArrowLeft: [s - step, v],
      ArrowUp: [s, v + step],
      ArrowDown: [s, v - step],
      PageUp: [s, v + 0.1],
      PageDown: [s, v - 0.1],
      Home: [0, v],
      End: [1, v],
    }
    const to = moves[event.key]
    if (!to) return
    event.preventDefault()
    go(...to)
  }
  const shared = { min: 0, max: 100, onKeyDown }

  return (
    <div
      dir="ltr"
      className="dw-color-plane"
      onPointerDown={(event) => {
        if (event.button !== 0) return
        // The press would take the focus away again.
        event.preventDefault()
        event.currentTarget.setPointerCapture(event.pointerId)
        across.current?.focus()
        point(event)
      }}
      onPointerMove={(event) => {
        if (event.currentTarget.hasPointerCapture(event.pointerId)) point(event)
      }}
    >
      <div className="dw-color-plane-dots" style={{ backgroundColor: `hsl(${hue} 100% 50%)` }} />
      <div
        className="dw-color-mark"
        style={{ left: `${s * 100}%`, bottom: `${v * 100}%`, backgroundColor: css }}
      >
        <input
          {...shared}
          type="range"
          ref={across}
          className="dw-hidden"
          aria-label={saturationLabel}
          value={percent(s)}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            go(event.currentTarget.valueAsNumber / 100, v)
          }
          aria-valuetext={`${percent(s)}%`}
        />
        <input
          {...shared}
          type="range"
          className="dw-hidden"
          tabIndex={-1}
          aria-label={brightnessLabel}
          aria-orientation="vertical"
          value={percent(v)}
          onChange={(event: ChangeEvent<HTMLInputElement>) =>
            go(s, event.currentTarget.valueAsNumber / 100)
          }
          aria-valuetext={`${percent(v)}%`}
        />
      </div>
    </div>
  )
}
