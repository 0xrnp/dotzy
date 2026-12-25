import { useLayoutEffect, useState } from 'react'

const SECOND = 1000

/** "3.4 s", "42 s", "2 min 10 s", "1 h 5 min". */
export function formatDuration(milliseconds: number): string {
  // Nothing takes no time at all, however quick it was.
  const ms = Math.max(100, milliseconds)
  if (ms < 9950) return `${(ms / SECOND).toFixed(1)} s`
  const seconds = Math.round(ms / SECOND)
  if (seconds < 60) return `${seconds} s`
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes} min ${seconds % 60} s`
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min`
}

interface ElapsedProps {
  since: number
  format: (milliseconds: number) => string
}

/** Counts whole seconds by itself, so that nothing around it has to render again. */
export function Elapsed({ since, format }: ElapsedProps) {
  // A server writes no time that has passed, because the browser would come to another one.
  const [now, setNow] = useState(since)

  useLayoutEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    const tick = () => {
      const at = Date.now()
      setNow(at)
      // Aimed at the next whole second since the start. An interval would drift past one.
      timer = setTimeout(tick, SECOND - (Math.max(0, at - since) % SECOND))
    }
    tick()
    return () => clearTimeout(timer)
  }, [since])

  const seconds = Math.floor(Math.max(0, now - since) / SECOND)
  return seconds < 10 ? `${seconds} s` : format(seconds * SECOND)
}
