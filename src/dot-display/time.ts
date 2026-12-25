import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { inDevelopment } from '../look/dev'

function everySecond(notify: () => void): () => void {
  let timer: ReturnType<typeof setTimeout>
  const wait = () => {
    timer = setTimeout(
      () => {
        notify()
        wait()
      },
      1000 - (Date.now() % 1000),
    )
  }
  wait()
  return () => clearTimeout(timer)
}

/** Zones often come from a profile or an address, and a wrong one must not take the page down. */
function isZone(timeZone: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone })
    return true
  } catch {
    return false
  }
}

/** Seconds since 1970, renewed on each second or each minute. A server does not know it: `null`. */
export function useNow(seconds: boolean): number | null {
  const step = seconds ? 1 : 60
  return useSyncExternalStore(
    everySecond,
    () => Math.floor(Date.now() / 1000 / step) * step,
    () => null,
  )
}

/** The zone, or none when nobody knows it: then the time is the visitor's own. */
export function useZone(component: string, timeZone: string | undefined): string | undefined {
  const unknown = useMemo(() => timeZone !== undefined && !isZone(timeZone), [timeZone])
  useEffect(() => {
    if (unknown && inDevelopment())
      console.warn(
        `${component}: there is no time zone "${timeZone}", so this is the visitor's own.`,
      )
  }, [unknown, component, timeZone])
  return unknown ? undefined : timeZone
}
