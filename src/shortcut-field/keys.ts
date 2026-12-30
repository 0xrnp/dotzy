/** A key that was pressed, as the browser or React tells of it. */
export interface ShortcutEvent {
  key: string
  keyCode: number
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
  isComposing?: boolean | undefined
  nativeEvent?: { isComposing: boolean } | undefined
  getModifierState?(key: 'AltGraph'): boolean
}

export const isApple = () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)

const MODIFIERS = ['Mod', 'Ctrl', 'Meta', 'Alt', 'Shift'] as const
type Modifier = (typeof MODIFIERS)[number]

const NAMED =
  /^(?:Enter|Escape|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Arrow(?:Up|Down|Left|Right)|F(?:[1-9]|1\d|2[0-4]))$/
/** Neither a letter nor a digit, so that Shift may be needed to write it, or not, by the keyboard. */
const isSign = (key: string) => key.length === 1 && !/[\p{L}\p{N}]/u.test(key)

/** One text for each shortcut, whatever its order. A sign has no Shift, which other keyboards need elsewhere. */
function write(modifiers: ReadonlySet<Modifier>, key: string) {
  const alone = !MODIFIERS.some((one) => one !== 'Shift' && modifiers.has(one))
  const kept = MODIFIERS.filter(
    (one) => modifiers.has(one) && !(one === 'Shift' && alone && isSign(key)),
  )
  return [...kept, key].join('+')
}

/** The modifiers that are down. On Apple devices Cmd is `Mod`, and elsewhere Ctrl is. */
export function heldKeys(event: ShortcutEvent, apple: boolean): ReadonlySet<Modifier> {
  const { ctrlKey, metaKey, altKey, shiftKey } = event
  const held: [Modifier, boolean][] = [
    ['Mod', apple ? metaKey : ctrlKey],
    ['Ctrl', apple && ctrlKey],
    ['Meta', !apple && metaKey],
    ['Alt', altKey],
    ['Shift', shiftKey],
  ]
  return new Set(held.filter(([, down]) => down).map(([name]) => name))
}

/** What is written on the key, or nothing for one that is no part of a shortcut. */
function keyOf(event: ShortcutEvent, apple: boolean): string | null {
  const { key, keyCode, ctrlKey, metaKey, altKey } = event
  if (NAMED.test(key)) return key
  if (key === ' ' || (altKey && keyCode === 32)) return 'Space'
  if (/^[a-z0-9]$/i.test(key)) return key.toUpperCase()
  const modified = ctrlKey || metaKey || altKey
  const plain = /^[!-~]$/.test(key)
  // With Option a Mac writes another sign, and Cyrillic keys have no Latin letter. The code has both.
  const known = (keyCode >= 48 && keyCode <= 57) || (keyCode >= 65 && keyCode <= 90)
  if (known && (modified || (key.length === 1 && !plain))) return String.fromCharCode(keyCode)
  if (altKey && apple) return null
  if (plain) return key
  return key.length === 1 && key > '\u00a0' ? key.toUpperCase() : null
}

/** A shortcut as text, or nothing for a modifier alone, a dead key and what is being written. */
export function shortcutOf(event: ShortcutEvent, apple: boolean): string | null {
  // The Enter that ends a word in Japanese is known by its code only, in Safari.
  if (event.isComposing || event.nativeEvent?.isComposing || event.keyCode === 229) return null
  // The key for a third sign says that it is Ctrl and Alt on Windows, and neither on Linux.
  const third = event.ctrlKey || !event.altKey
  if (!apple && third && event.getModifierState?.('AltGraph')) return null
  const key = keyOf(event, apple)
  return key && write(heldKeys(event, apple), key)
}

/** The same text for every way to write a shortcut, to compare them by. Empty with a name that is none. */
export function plainOf(shortcut: string, apple: boolean): string {
  // A "+" at the end is the plus key itself, as in "Mod++".
  const parts = shortcut.split(/\+(?=.)/)
  const key = parts.pop() ?? ''
  const names = MODIFIERS.map((one) => one.toLowerCase())
  // Without the name it would be the bare key, which people press all the time.
  if (parts.some((part) => !names.includes(part.toLowerCase()))) return ''
  const own = apple ? 'Meta' : 'Ctrl'
  const modifiers = MODIFIERS.filter((one) =>
    parts.some((part) => part.toLowerCase() === one.toLowerCase()),
  ).map((one) => (one === own ? 'Mod' : one))
  return write(new Set(modifiers), key).toLowerCase()
}

/** Whether keys that were pressed are a shortcut. Many keyboards need Shift to write a sign. */
export function isSame(pressed: string, shortcut: string, apple: boolean): boolean {
  const [one, other] = [plainOf(pressed, apple), plainOf(shortcut, apple)]
  if (one === '' || other === '') return false
  return one === other || (isSign(other.slice(-1)) && one.replace('shift+', '') === other)
}

/**
 * Whether a key event is a shortcut such as `Mod+Shift+K`, as `ShortcutField` writes it. `Mod` is
 * Cmd on Apple devices and Ctrl elsewhere. Never while someone writes Japanese or Chinese.
 */
export function matchesShortcut(event: ShortcutEvent, shortcut: string | null | undefined) {
  if (!shortcut) return false
  const apple = isApple()
  const pressed = shortcutOf(event, apple)
  return pressed !== null && isSame(pressed, shortcut, apple)
}
