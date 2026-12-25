import { useEffect, useRef } from 'react'

const write = (input: HTMLInputElement, value: string) =>
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, value)

/**
 * For a value that no native control has changed. Once a change made by a person is drawn, the
 * input that holds it fires `input`, so that a form hears of it as it does of what is typed.
 * `value` is what the input holds. Call `changed` when it changes by hand.
 */
export function useTell(value: string) {
  const input = useRef<HTMLInputElement>(null)
  const before = useRef(value)
  const byHand = useRef(false)
  useEffect(() => {
    if (before.current === value) return
    before.current = value
    const told = byHand.current ? input.current : null
    byHand.current = false
    if (!told) return
    const now = told.value
    // React calls `onChange` only for a value it has not seen, and it sees every plain write.
    told.value = ''
    write(told, now)
    told.dispatchEvent(new Event('input', { bubbles: true }))
  })
  const changed = () => {
    byHand.current = true
  }
  return { input, changed }
}
