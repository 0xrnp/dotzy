import { useCallback, useMemo, useState } from 'react'
import type { Motion } from '../engine/wire'
import { readSaved, save as store, useSaved } from '../look/saved'
import type { Mode, ThemeName } from '../look/theme'
import { MODES, MOTIONS, STORAGE_KEY } from './saved-theme-script'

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

const isMotion = (value: unknown): value is Motion =>
  typeof value === 'string' && MOTIONS.includes(value)
const isMode = (value: unknown): value is Mode => typeof value === 'string' && MODES.includes(value)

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
  const text = useSaved(storageKey)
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
      store(
        storageKey,
        JSON.stringify({ theme, mode, motion, ...parse(readSaved(storageKey)), ...choice }),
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
