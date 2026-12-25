import { type RefObject, useEffect, useRef, useState } from 'react'

/** A ref of an element, its id, or a function that finds it. */
export type TourTarget = RefObject<Element | null> | string | (() => Element | null)

const SOON = 60
/** A timer that is asked for more fires at once. */
const LONGEST = 2 ** 31 - 1

const ask = (target: () => Element | null): Element | null => {
  try {
    return target()
  } catch {
    // Often it reads something of an element that is not there yet.
    return null
  }
}

const find = (target: TourTarget): Element | null => {
  const found =
    typeof target === 'string'
      ? document.getElementById(target)
      : typeof target === 'function'
        ? ask(target)
        : target.current
  // One that is hidden, such as in a closed menu, cannot be shown to anybody.
  return found?.isConnected && (found.checkVisibility?.() ?? true) ? found : null
}

/**
 * The element of a step, as soon as it is on the page. While it is missing `onMissing` counts down.
 */
export function useTarget(
  key: string | undefined,
  target: TourTarget | undefined,
  wait: number,
  onMissing: () => void,
): Element | null {
  const [found, setFound] = useState<{ key: string; element: Element | null }>()
  const latest = useRef({ target, onMissing })
  useEffect(() => {
    latest.current = { target, onMissing }
  })

  const asks = target !== undefined
  useEffect(() => {
    if (key === undefined || !asks) return
    let timer: ReturnType<typeof setTimeout> | undefined
    const look = () => {
      const { target: asked } = latest.current
      const element = asked === undefined ? null : find(asked)
      setFound((old) =>
        old && old.key === key && old.element === element ? old : { key, element },
      )
      if (element) {
        clearTimeout(timer)
        timer = undefined
      } else if (wait <= LONGEST) timer ??= setTimeout(() => latest.current.onMissing(), wait)
    }
    look()
    // A page may change a hundred things at once, and one look at the end of it is enough.
    let soon: ReturnType<typeof setTimeout> | undefined
    const parts = new MutationObserver(() => {
      soon ??= setTimeout(() => {
        soon = undefined
        look()
      }, SOON)
    })
    parts.observe(document.body, {
      childList: true,
      subtree: true,
      attributeFilter: ['id', 'hidden', 'class', 'style', 'open'],
    })
    return () => {
      parts.disconnect()
      clearTimeout(soon)
      clearTimeout(timer)
    }
  }, [key, asks, wait])
  // What was found for the step before is not the element of this one.
  return asks && found && found.key === key ? found.element : null
}
