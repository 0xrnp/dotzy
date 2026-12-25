import { useLayoutEffect, useState } from 'react'

const known = (time: number | undefined) =>
  time !== undefined && Number.isFinite(time) ? time : undefined

/**
 * Since when some work runs, and how many milliseconds it took. What the page does not say is
 * measured from the moment the work was first seen here.
 */
export function useTook(
  busy: boolean,
  startedAt: number | undefined,
  duration: number | undefined,
): { since: number | undefined; took: number | undefined } {
  const [seen, setSeen] = useState<{ from: number; to?: number }>()
  useLayoutEffect(() => {
    if (!busy) return
    const from = Date.now()
    setSeen({ from })
    return () => setSeen({ from, to: Date.now() })
  }, [busy])
  const since = known(startedAt) ?? seen?.from
  const measured = seen?.to === undefined || since === undefined ? undefined : seen.to - since
  const took = known(duration) ?? measured
  return { since, took: took === undefined ? undefined : Math.max(0, took) }
}
