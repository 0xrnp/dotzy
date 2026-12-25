import { type CSSProperties, useEffect, useLayoutEffect, useRef } from 'react'
import { useWidth } from '../chart/use-plot'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
import { compose, Display, fitSize, plan, widthOf } from './display'
import './dot-display.css'

interface PanelProps {
  text: string
  size: number
  color: Tone
  /** Dots from left to right, or as many as the text needs. */
  columns: number | undefined
  /** Gets smaller until all of it can be seen, instead of running past. */
  shrinks?: boolean | undefined
}

/** The board, for the eye only. What is around it must say the same in text. */
export function Panel({ text, size, color, columns, shrinks = false }: PanelProps) {
  const live = useLive()
  const wasThere = useRef(!live)
  const [box, width] = useWidth<HTMLSpanElement>()
  const canvas = useRef<HTMLCanvasElement>(null)
  const display = useRef<Display | null>(null)
  const { motion, revision } = useDotwork()

  const mayRun = motion === 'lively' || shrinks
  const wanted = columns ?? widthOf(text)
  // Zero is a box that has not been measured, or one that nobody sees.
  const fitting = shrinks ? Math.min(size, width / wanted) : fitSize(text, size, width, mayRun)
  const gap = width === 0 ? size : fitting
  const most = width === 0 ? wanted : Math.min(wanted, Math.floor(width / gap + 0.01))
  const now = plan(text, Math.max(8, most), mayRun)
  const latest = useRef({ now, gap, color, motion })
  latest.current = { now, gap, color, motion }

  // Before the browser paints, so that the dots of the server are never gone.
  useLayoutEffect(() => {
    if (!live || !canvas.current) return
    const { now, gap, color, motion } = latest.current
    display.current = new Display(canvas.current, now, {
      gap,
      motion,
      wasThere: wasThere.current,
    })
    if (wasThere.current) display.current.show(now, gap, color)
    wasThere.current = false
    return () => {
      display.current?.destroy()
      display.current = null
    }
  }, [live])

  useEffect(() => display.current?.setMotion(motion), [motion])
  useEffect(() => display.current?.refresh(revision), [revision])

  const shown = JSON.stringify(now)
  useEffect(() => {
    // The first width is measured in the same breath, and a wave that starts twice is a jump.
    if (width > 0) display.current?.show(JSON.parse(shown), gap, color)
  }, [shown, gap, color, width])

  return (
    <span
      aria-hidden="true"
      className="dw-dot-display-panel"
      style={{ '--dw-dot-width': `${wanted * size}px` } as CSSProperties}
    >
      <span
        ref={box}
        className="dw-dot-display-box"
        style={{ height: now.rows * gap }}
        onPointerEnter={() => display.current?.hold(true)}
        onPointerLeave={() => display.current?.hold(false)}
      >
        {live ? (
          <canvas ref={canvas} />
        ) : (
          <Still text={text} columns={wanted} size={size} color={color} />
        )}
      </span>
    </span>
  )
}

interface StillProps {
  text: string
  columns: number
  size: number
  color: Tone
}

/** The same board without scripts. */
function Still({ text, columns, size, color }: StillProps) {
  const now = plan(text, columns, true)
  const lit = compose(now)
  const dots: string[] = []
  lit.forEach((on, dot) => {
    if (on) dots.push(`M${(dot % columns) + 0.5} ${Math.floor(dot / columns) + 0.5}h0`)
  })
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${columns} ${now.rows}`}
      width={columns * size}
      height={now.rows * size}
      style={{ backgroundSize: `${size}px ${size}px` }}
    >
      <path d={dots.join('')} stroke={cssColor(color)} />
    </svg>
  )
}
