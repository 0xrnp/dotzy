import { type RefCallback, useCallback, useEffect, useMemo, useState } from 'react'

export interface PlayerOptions {
  /** How many steps there are. */
  length: number
  /** Speed at the start. 2 is twice as fast. */
  speed?: number | undefined
  /** Starts over after the last step. */
  loop?: boolean | undefined
  /** Milliseconds a step stays at speed 1. Give a function when some steps need longer. */
  stepTime?: number | ((step: number) => number) | undefined
}

export interface PlayerHandle {
  /** The step to show, from 0. */
  step: number
  length: number
  playing: boolean
  speed: number
  /** Goes on from here, or from the start when this is the last step. */
  play: () => void
  pause: () => void
  /** One step forward. Like `back` and `goTo`, it stops playing, because someone took over. */
  next: () => void
  back: () => void
  goTo: (step: number) => void
  setSpeed: (speed: number) => void
  /** Put this on the element around the picture, so that playing stops when it is off screen. */
  ref: RefCallback<Element>
}

/** Keeps the step of an explanation. `<Player>` makes its own, so use this only to share the step. */
export function usePlayer({
  length,
  speed: firstSpeed = 1,
  loop = false,
  stepTime = 1800,
}: PlayerOptions): PlayerHandle {
  const [held, setHeld] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(firstSpeed)
  const last = Math.max(0, length - 1)
  // Kept as it is, so a list that gets shorter and longer again does not lose the place.
  const step = Math.min(held, last)
  const time = (typeof stepTime === 'function' ? stepTime(step) : stepTime) / Math.max(0.1, speed)
  const running = playing && last > 0 && (loop || step < last)

  useEffect(() => {
    if (!running) return
    const timer = setTimeout(() => {
      if (document.hidden) return setPlaying(false)
      const next = step < last ? step + 1 : 0
      setHeld(next)
      if (next === last && !loop) setPlaying(false)
    }, time)
    return () => clearTimeout(timer)
  }, [running, step, last, loop, time])

  const ref = useCallback((element: Element | null) => {
    if (!element) return
    const observer = new IntersectionObserver((entries) => {
      if (entries.at(-1)?.isIntersecting === false) setPlaying(false)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [])

  return useMemo(() => {
    const goTo = (to: number) => {
      setPlaying(false)
      setHeld(Math.min(last, Math.max(0, Math.round(to))))
    }
    // From the newest step, so calling it twice at once moves two steps.
    const move = (by: number) => {
      setPlaying(false)
      setHeld((now) => Math.min(last, Math.max(0, Math.min(now, last) + by)))
    }
    return {
      step,
      length,
      playing: running,
      speed,
      play: () => {
        if (last === 0) return
        // The reader has already read this step, so play does something at once.
        const next = step < last ? step + 1 : 0
        setHeld(next)
        setPlaying(loop || next < last)
      },
      pause: () => setPlaying(false),
      next: () => move(1),
      back: () => move(-1),
      goTo,
      setSpeed,
      ref,
    }
  }, [step, length, last, loop, running, speed, ref])
}
