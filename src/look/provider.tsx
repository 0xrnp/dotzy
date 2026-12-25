import {
  type ComponentPropsWithoutRef,
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import type { Motion } from '../engine/wire'
import { knownLocale } from './known-locale'
import { colorStyle, type Mode, type Theme, type ThemeTokens } from './theme'
import './themes.css'
import './tokens.css'

interface DotzyContext {
  motion: Motion
  /** As the page asked for, if there is such a one. Use `useLocale` to write something. */
  locale: string | undefined
  /** Changes when the variables may have changed, so canvases read them again. */
  revision: string
  /**
   * Where dialogs, menus and toasts render, so they keep the theme. `null` until the provider has
   * mounted, and `undefined` without a provider, which means the page body.
   */
  portal: HTMLElement | null | undefined
}

const Context = createContext<DotzyContext>({
  motion: 'lively',
  locale: undefined,
  revision: '',
  portal: undefined,
})

function useMedia(query: string) {
  const watch = useCallback(
    (notify: () => void) => {
      const media = matchMedia(query)
      media.addEventListener('change', notify)
      return () => media.removeEventListener('change', notify)
    },
    [query],
  )
  return useSyncExternalStore(
    watch,
    () => matchMedia(query).matches,
    () => false,
  )
}

const NOTHING: Partial<ThemeTokens> = {}

export interface DotzyProps extends ComponentPropsWithoutRef<'div'> {
  /** A name from the library, or a theme of your own. */
  theme?: Theme
  /**
   * Colours of your own over those of the theme, for example `{ done: 'var(--dz-good)' }` for green
   * successes.
   */
  colors?: Partial<ThemeTokens> | undefined
  /** Light, dark, or whatever the visitor's system says. */
  mode?: Mode
  /**
   * `lively` lets wires that work flow. `calm` moves only on change or while loading. The visitor's
   * reduced-motion setting always wins.
   */
  motion?: Motion | undefined
  /**
   * How numbers and dates are written, such as `en-IN`. Left out, everyone sees them as their own
   * browser writes them.
   */
  locale?: string | undefined
}

export function Dotzy({
  theme = 'ink',
  colors = NOTHING,
  mode = 'system',
  motion = 'lively',
  locale,
  style,
  children,
  ...rest
}: DotzyProps) {
  const [portal, setPortal] = useState<HTMLElement | null>(null)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const systemIsDark = useMedia('(prefers-color-scheme: dark)')
  const side = mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode
  const revision = `${side}/${theme}/${JSON.stringify(colors)}`
  const value = useMemo<DotzyContext>(
    () => ({
      motion: reduced ? 'off' : motion,
      locale: knownLocale(locale),
      revision,
      portal,
    }),
    [motion, reduced, locale, revision, portal],
  )
  return (
    <Context value={value}>
      <div
        {...rest}
        data-dz=""
        data-dz-theme={theme}
        data-dz-mode={mode}
        data-dz-motion={value.motion}
        style={{ ...colorStyle(colors), ...style }}
      >
        {children}
        <div ref={setPortal} data-dz-portal="" />
      </div>
    </Context>
  )
}

/** What a component of your own needs to fit in: movement, and where its popups go. */
export const useDotzy = () => useContext(Context)
