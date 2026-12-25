import type { KeyboardEvent } from 'react'

/**
 * Whether a key belongs to an input method, such as the Enter that ends a word in Japanese. Safari
 * ends the word before it tells of that Enter, and only the code 229 is left to know it by.
 */
export const isComposing = (event: KeyboardEvent) =>
  event.nativeEvent.isComposing || event.keyCode === 229
