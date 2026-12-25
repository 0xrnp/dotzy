import { type RefObject, useEffect, useRef } from 'react'

/**
 * Calls `leave` when a style of the page takes the box off the screen, as in a tab that is closed.
 * Nobody could see then that something still listens or plays, and nobody could stop it.
 */
export function useOffScreen(box: RefObject<HTMLElement | null>, leave: () => void): void {
  const latest = useRef(leave)
  latest.current = leave
  useEffect(() => {
    const element = box.current
    if (!element) return
    let was = false
    const seen = new ResizeObserver(() => {
      const is = element.getClientRects().length > 0
      if (was && !is) latest.current()
      was = is
    })
    seen.observe(element)
    return () => seen.disconnect()
  }, [box])
}
