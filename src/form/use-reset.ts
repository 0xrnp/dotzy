import { type RefObject, useEffect, useRef } from 'react'

/** Forgets what is not the value, such as a text that is still being typed, when the form is reset. */
export function useReset(inside: RefObject<Element | null>, forget: () => void) {
  const latest = useRef(forget)
  useEffect(() => {
    latest.current = forget
  })
  useEffect(() => {
    const form = inside.current?.closest('form')
    const reset = () => latest.current()
    form?.addEventListener('reset', reset)
    return () => form?.removeEventListener('reset', reset)
  }, [inside])
}
