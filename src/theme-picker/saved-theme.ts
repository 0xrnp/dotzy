import { useCallback, useMemo, useState, useSyncExternalStore } from 'react'
import type { Motion } from '../engine/wire'
import type { Mode, ThemeName } from '../look/theme'

export interface ThemeChoice {
  /** A built-in name, or one that your own CSS defines. */
  theme: ThemeName | (string & {})
  mode: Mode
  /** How much moves. A page where things keep moving has to let people stop it. */
  motion?: Motion | undefined
}

export interface SavedThemeOptions {
  /** What a visitor sees who has not chosen yet. */
  defaults?: Partial<ThemeChoice> | undefined
  /** Where the choice is kept. Change it when two sites share one address. */
  storageKey?: string | undefined
}

export interface SavedTheme extends ThemeChoice {
  save: (choice: Partial<ThemeChoice>) => void
  /** Spread onto `<Dotwork>`. */
  provider: ThemeChoice & { suppressHydrationWarning: true }
  /** Spread onto `<ThemePicker>`. */
  picker: {
    value: ThemeChoice
    onValueChange: (choice: ThemeChoice) => void
    onPreview: (choice: ThemeChoice | null) => void
  }
}

const STORAGE_KEY = 'dotwork-theme'
const MODES: readonly string[] = ['light', 'dark', 'system'] satisfies Mode[]
const MOTIONS: readonly string[] = ['lively', 'calm', 'off'] satisfies Motion[]
const isMotion = (value: unknown): value is Motion =>
  typeof value === 'string' && MOTIONS.includes(value)
const isMode = (value: unknown): value is Mode => typeof value === 'string' && MODES.includes(value)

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
function read(key: string): string | null {
  const kept = unsaved.get(key)
  if (kept !== undefined) return kept
  try {
    return localStorage.getItem(key)
  } catch {
    return null
  }
}

function write(key: string, text: string) {
  try {
    localStorage.setItem(key, text)
    unsaved.delete(key)
  } catch {
    unsaved.set(key, text)
  }
  for (const notify of listeners) notify()
}

/** Anything may have been written there, also by an older version of the site. */
function parse(text: string | null): Partial<ThemeChoice> {
  if (!text) return {}
  try {
    const found: unknown = JSON.parse(text)
    if (typeof found !== 'object' || found === null) return {}
    return {
      ...('theme' in found && typeof found.theme === 'string' ? { theme: found.theme } : {}),
      ...('mode' in found && isMode(found.mode) ? { mode: found.mode } : {}),
      ...('motion' in found && isMotion(found.motion) ? { motion: found.motion } : {}),
    }
  } catch {
    return {}
  }
}

/**
 * Remembers the visitor's theme in this browser and follows their other tabs.
 *
 * ```tsx
 * const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
 * <Dotwork {...saved.provider}>
 *   <ThemePicker {...saved.picker} />
 * </Dotwork>
 * ```
 *
 * A server cannot know the choice, so its HTML has the defaults. `savedThemeScript` corrects that
 * before anything is painted.
 */
export function useSavedTheme({
  defaults,
  storageKey = STORAGE_KEY,
}: SavedThemeOptions = {}): SavedTheme {
  const text = useSyncExternalStore(
    subscribe,
    () => read(storageKey),
    () => null,
  )
  const theme = defaults?.theme ?? 'ink'
  const mode = defaults?.mode ?? 'system'
  const motion = defaults?.motion ?? 'lively'
  const value = useMemo<ThemeChoice>(
    () => ({ theme, mode, motion, ...parse(text) }),
    [theme, mode, motion, text],
  )
  const [preview, setPreview] = useState<ThemeChoice | null>(null)
  const shown = preview ?? value

  const save = useCallback(
    (choice: Partial<ThemeChoice>) =>
      write(
        storageKey,
        JSON.stringify({ theme, mode, motion, ...parse(read(storageKey)), ...choice }),
      ),
    [storageKey, theme, mode, motion],
  )
  return {
    ...shown,
    save,
    // The script may have changed these attributes before React compares them.
    provider: { ...shown, suppressHydrationWarning: true },
    picker: { value, onValueChange: save, onPreview: setPreview },
  }
}

/**
 * Script text that puts the saved theme on the page before the first paint, so that a page made on
 * a server does not flash in the wrong colours. Use the same `storageKey` as `useSavedTheme`.
 *
 * It changes the closest `<Dotwork>` around it, or else `<html>`.
 *
 * Next.js: put it first inside the provider, in the client component that has the hook, and use
 * that component in `app/layout.tsx`.
 *
 * ```tsx
 * 'use client'
 * export function Site({ children }: { children: React.ReactNode }) {
 *   const saved = useSavedTheme({ defaults: { theme: 'petrol' } })
 *   return (
 *     <Dotwork {...saved.provider}>
 *       <script>{savedThemeScript()}</script>
 *       {children}
 *     </Dotwork>
 *   )
 * }
 * ```
 *
 * A plain page, also one that React fills in later: give `<html>` the defaults, and
 * write the text into a script in the head when you build the page. It must not be `defer`,
 * `async` or a module, because those run too late.
 *
 * ```html
 * <html data-dw data-dw-theme="petrol" data-dw-mode="system">
 *   <head><script>…the text…</script></head>
 * ```
 *
 * With a content security policy, give the script your nonce, or allow the hash of its text.
 */
export function savedThemeScript({
  storageKey = STORAGE_KEY,
}: Pick<SavedThemeOptions, 'storageKey'> = {}): string {
  // `</script>` inside a script ends it, wherever it stands.
  const key = JSON.stringify(storageKey).replaceAll('<', '\\u003c')
  return `(function(){try{var c=JSON.parse(localStorage.getItem(${key}))||{},s=document.currentScript,e=s&&s.closest("[data-dw]")||document.documentElement;if(typeof c.theme=="string")e.setAttribute("data-dw-theme",c.theme);if(/^(${MODES.join('|')})$/.test(c.mode))e.setAttribute("data-dw-mode",c.mode);if(/^(${MOTIONS.join('|')})$/.test(c.motion))e.setAttribute("data-dw-motion",c.motion)}catch(_){}})()`
}
