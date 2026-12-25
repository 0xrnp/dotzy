import { type RefObject, useEffect, useRef } from 'react'

/**
 * Calls back when the form of a field is reset, unless the page prevents it. The page can do so
 * until the event has passed every element, so it is heard at the very end of its way.
 */
export function onReset(field: Element, forget: () => void): () => void {
  const page = field.getRootNode()
  const heard = (event: Event) => {
    const tied = field.matches('[form]') ? field : field.querySelector('[form]')
    const form = tied && 'form' in tied ? tied.form : field.closest('form')
    if (event.target === form && !event.defaultPrevented) forget()
  }
  page.addEventListener('reset', heard)
  return () => page.removeEventListener('reset', heard)
}

/** Forgets what is not the value, such as a text that is still being typed, when the form is reset. */
export function useReset(inside: RefObject<Element | null>, forget: () => void) {
  const latest = useRef(forget)
  useEffect(() => {
    latest.current = forget
  })
  useEffect(
    () => (inside.current ? onReset(inside.current, () => latest.current()) : undefined),
    [inside],
  )
}
