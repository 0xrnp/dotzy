import { useEffect, useRef } from 'react'

const isApple = () => /Mac|iPhone|iPad|iPod/.test(navigator.userAgent)

/** Takes strings such as "mod+k", where mod is Cmd on Apple devices and Ctrl elsewhere. */
function matches(event: KeyboardEvent, hotkey: string): boolean {
  const parts = hotkey.toLowerCase().split('+')
  const key = parts.pop()
  const has = (name: string) => parts.includes(name)
  const mod = has('mod')
  return (
    event.key.toLowerCase() === key &&
    event.metaKey === (has('meta') || (mod && isApple())) &&
    event.ctrlKey === (has('ctrl') || (mod && !isApple())) &&
    event.altKey === has('alt') &&
    event.shiftKey === has('shift')
  )
}

export function useHotkey(hotkey: string | undefined, onPress: () => boolean) {
  const latest = useRef(onPress)
  latest.current = onPress
  useEffect(() => {
    if (!hotkey) return
    const listen = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.repeat || event.isComposing) return
      if (matches(event, hotkey) && latest.current()) event.preventDefault()
    }
    document.addEventListener('keydown', listen)
    return () => document.removeEventListener('keydown', listen)
  }, [hotkey])
}
