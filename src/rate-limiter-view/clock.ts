import { type RefCallback, useCallback, useEffect, useRef, useState } from 'react'

/** Milliseconds between two looks at the clock. */
const TICK = 80
/** Seconds that one look can add at most, so a computer that slept does not jump ahead. */
const LEAP = 0.5

export interface Clock {
  /** Seconds since the first press, without the time in which nothing happened. */
  now: number
  /** The exact time of a press. */
  read: () => number
  reset: () => void
  /** For something in the figure that has to be in sight. */
  ref: RefCallback<Element>
}

/** Runs up to `until` and rests there. It also rests when nobody can see it. */
export function useClock(until: number): Clock {
  const [now, setNow] = useState(0)
  const [seen, setSeen] = useState(true)
  const [shown, setShown] = useState(true)
  /** `real` is the time of the page at the last look, or null at rest. */
  const held = useRef<{ at: number; real: number | null }>({ at: 0, real: null })
  const running = seen && shown && now < until

  const look = useCallback(() => {
    const { at, real } = held.current
    if (real === null) return at
    const next = performance.now()
    held.current = { at: at + Math.min(LEAP, (next - real) / 1000), real: next }
    return held.current.at
  }, [])

  useEffect(() => {
    if (!running) return
    held.current.real = performance.now()
    const timer = setInterval(() => {
      const at = Math.min(until, look())
      held.current.at = at
      setNow(at)
    }, TICK)
    return () => {
      clearInterval(timer)
      held.current.real = null
    }
  }, [running, until, look])

  useEffect(() => {
    const change = () => setShown(!document.hidden)
    change()
    document.addEventListener('visibilitychange', change)
    return () => document.removeEventListener('visibilitychange', change)
  }, [])

  const ref = useCallback((element: Element | null) => {
    if (!element) return
    const observer = new IntersectionObserver((entries) =>
      setSeen(entries.at(-1)?.isIntersecting ?? true),
    )
    // Whoever sees only the buttons is still looking.
    observer.observe(element.closest('figure') ?? element)
    return () => observer.disconnect()
  }, [])

  return {
    now,
    read: () => {
      const at = look()
      setNow(at)
      return at
    },
    reset: () => {
      held.current = { at: 0, real: null }
      setNow(0)
    },
    ref,
  }
}
