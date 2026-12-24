import { type RefObject, startTransition, useEffect, useRef, useState } from 'react'
import { useDotwork } from '../look/provider'
import { LinePlot, type PlotFrame, type PlotOptions } from './plot'

type Fixed = Pick<PlotOptions, 'pad' | 'weight'>

/** Keeps a canvas showing `frame` with the colours around it. Returns the plot, for lighting it. */
export function usePlot(
  canvas: RefObject<HTMLCanvasElement | null>,
  frame: PlotFrame,
  { pad, weight }: Fixed,
): RefObject<LinePlot | null> {
  const { motion, revision } = useDotwork()
  const plot = useRef<LinePlot | null>(null)
  const latest = useRef({ frame, motion })
  latest.current = { frame, motion }

  useEffect(() => {
    if (!canvas.current) return
    const { frame: first, motion: speed } = latest.current
    const made = new LinePlot(canvas.current, { pad, weight, motion: speed })
    made.update(first)
    plot.current = made
    return () => {
      made.destroy()
      plot.current = null
    }
  }, [canvas, pad, weight])

  useEffect(() => plot.current?.adapt(motion, revision), [motion, revision])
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
