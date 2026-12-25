import { useState } from 'react'

/**
 * Which of several is read. It is kept by its key, so what comes in front of it does not move it.
 * When it is gone, what stands in its place is read.
 */
export function usePicked(
  keys: readonly string[],
): [index: number | null, pick: (index: number | null) => void] {
  const [held, setHeld] = useState<{ index: number; key: string | undefined } | null>(null)
  const pick = (index: number | null) =>
    setHeld(index === null ? null : { index, key: keys[index] })
  if (held === null || keys.length === 0) return [null, pick]
  if (keys[held.index] === held.key) return [held.index, pick]
  const found = held.key === undefined ? -1 : keys.indexOf(held.key)
  return [found < 0 ? Math.min(held.index, keys.length - 1) : found, pick]
}
