import { type ComponentPropsWithoutRef, useSyncExternalStore } from 'react'
import './kbd.css'

export interface KbdProps extends Omit<ComponentPropsWithoutRef<'kbd'>, 'children'> {
  /** Such as "mod+k", where mod is Cmd on Apple devices and Ctrl elsewhere. */
  keys: string
  /** Replaces what a key shows, by its name in `keys`. */
  labels?: Partial<Record<string, string>> | undefined
  /** Replaces what a key is read as. */
  spokenLabels?: Partial<Record<string, string>> | undefined
}

/** What is shown and what is read. */
type Name = readonly [string, string]

const NAMES: Partial<Record<string, Name>> = {
  ctrl: ['Ctrl', 'Control'],
  alt: ['Alt', 'Alt'],
  shift: ['Shift', 'Shift'],
  meta: ['Meta', 'Meta'],
  enter: ['Enter', 'Enter'],
  escape: ['Esc', 'Escape'],
  space: ['Space', 'Space'],
  tab: ['Tab', 'Tab'],
  backspace: ['Backspace', 'Backspace'],
  delete: ['Del', 'Delete'],
  arrowup: ['↑', 'Up arrow'],
  arrowdown: ['↓', 'Down arrow'],
  arrowleft: ['←', 'Left arrow'],
  arrowright: ['→', 'Right arrow'],
}
const APPLE: Partial<Record<string, Name>> = {
  ...NAMES,
  mod: ['Cmd', 'Command'],
  meta: ['Cmd', 'Command'],
  alt: ['Option', 'Option'],
}
const OTHER: Partial<Record<string, Name>> = { ...NAMES, mod: ['Ctrl', 'Control'] }

const subscribe = () => () => {}
const isApple = () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)

export function Kbd({ keys, labels, spokenLabels, className, ...rest }: KbdProps) {
  // The server cannot know the device, so it and the first browser render both say Ctrl.
  const apple = useSyncExternalStore(subscribe, isApple, () => false)
  const table = apple ? APPLE : OTHER
  // A "+" at the end is the plus key itself, as in "mod++".
  const parts = keys.split(/\+(?=.)/).map((key) => {
    const name = key.toLowerCase()
    const plain = key.length === 1 ? key.toUpperCase() : key
    const [shown, spoken] = table[name] ?? [plain, plain === '+' ? 'Plus' : plain]
    return {
      name,
      shown: labels?.[name] ?? shown,
      spoken: spokenLabels?.[name] ?? spoken,
    }
  })
  return (
    <kbd {...rest} className={className ? `ww-kbd ${className}` : 'ww-kbd'}>
      <span className="ww-hidden">{parts.map((part) => part.spoken).join(' ')}</span>
      {parts.map((part) => (
        <span key={part.name} className="ww-kbd-key" aria-hidden="true">
          {part.shown}
        </span>
      ))}
    </kbd>
  )
}
