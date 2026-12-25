import { type RefObject, useEffect, useState } from 'react'

/** The way the page around an element reads. Known once scripts run. */
export function useDirection(element: RefObject<Element | null>): 'ltr' | 'rtl' {
  const [direction, setDirection] = useState<'ltr' | 'rtl'>('ltr')
  useEffect(() => {
    if (!element.current) return
    setDirection(getComputedStyle(element.current).direction === 'rtl' ? 'rtl' : 'ltr')
  })
  return direction
}
