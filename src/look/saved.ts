import { useSyncExternalStore } from 'react'

/** Choices the browser would not store. They last as long as the page. */
const unsaved = new Map<string, string>()
const listeners = new Set<() => void>()

function subscribe(notify: () => void) {
  const fromOtherTab = ({ key }: StorageEvent) => {
    // No key means that everything was cleared.
    if (key === null) unsaved.clear()
    else unsaved.delete(key)
    notify()
  }
  listeners.add(notify)
  addEventListener('storage', fromOtherTab)
  return () => {
    listeners.delete(notify)
    removeEventListener('storage', fromOtherTab)
  }
}

// Even looking at `localStorage` throws when a visitor blocks it.
export function readSaved(key: string): string | null {
  const kept = unsaved.get(key)
  if (kept !== undefined) return kept
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

export function save(key: string, text: string) {
  try {
    localStorage.setItem(key, text)
    unsaved.delete(key)
  } catch {
    unsaved.set(key, text)
  }
  for (const notify of listeners) notify()
}

/** What this browser keeps under a key, also when another tab changes it. Nothing on a server. */
export const useSaved = (key: string | undefined) =>
  useSyncExternalStore(
    subscribe,
    () => (key === undefined ? null : readSaved(key)),
    () => null,
  )
