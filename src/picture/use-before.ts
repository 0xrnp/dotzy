import { useState } from 'react'

/** What was shown before the value that is shown now, or undefined at first. */
export function useBefore<T>(value: T): T | undefined {
  const [[now, before], setShown] = useState<readonly [T, T | undefined]>([value, undefined])
  if (now === value) return before
  setShown([value, now])
  return now
}
