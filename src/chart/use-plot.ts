import { type RefObject, startTransition, useEffect, useRef, useState } from 'react'
import { useLook } from '../look/provider'
import { LinePlot, type PlotFrame, type PlotOptions } from './plot'

type Fixed = Pick<PlotOptions, 'pad' | 'weight'>

/** Keeps a canvas showing `frame` in the current look. Returns the plot, for lighting it. */
export function usePlot(
  canvas: RefObject<HTMLCanvasElement | null>,
  frame: PlotFrame,
  { pad, weight }: Fixed,
): RefObject<LinePlot | null> {
  const { look, motion, revision } = useLook()
  const plot = useRef<LinePlot | null>(null)
  const latest = useRef({ frame, look, motion })
  latest.current = { frame, look, motion }

  useEffect(() => {
    if (!canvas.current) return
    const { frame: first, look: now, motion: speed } = latest.current
    const options = { pad, weight, painter: now.painter, motion: speed }
    const made = new LinePlot(canvas.current, options)
    made.update(first)
    plot.current = made
    return () => {
      made.destroy()
      plot.current = null
    }
  }, [canvas, pad, weight])

  useEffect(() => plot.current?.look(look.painter, motion, revision), [look, motion, revision])
  useEffect(() => plot.current?.update(frame), [frame])
  return plot
}

/** The width of an element, 0 until it is known. */
export function useWidth<E extends HTMLElement>(): [RefObject<E | null>, number] {
  const ref = useRef<E>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setWidth(box.clientWidth)
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    measure()
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

/** The value from a moment ago, `null` at first. It follows at most once every `ms`. */
export function useLater<T>(value: T, ms: number): T | null {
  const [late, setLate] = useState<T | null>(null)
  const latest = useRef(value)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  latest.current = value
  useEffect(() => {
    if (value === late) return
    timer.current ??= setTimeout(() => {
      timer.current = undefined
      startTransition(() => setLate(latest.current))
    }, ms)
  }, [value, late, ms])
  useEffect(
    () => () => {
      clearTimeout(timer.current)
      timer.current = undefined
    },
    [],
  )
  return late
}
