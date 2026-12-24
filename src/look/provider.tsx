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
import { type Look, wireLook } from './look'
import { type Mode, type Theme, themeStyle } from './theme'
import './themes.css'
import './tokens.css'
import './controls.css'

interface LookContext {
  look: Look
  motion: Motion
  /** Changes when the variables may have changed, so canvases re-read them. */
  revision: string
  /**
   * Where dialogs, menus and toasts render, so they keep the look and theme. `null` until the
   * provider has mounted, and `undefined` without a provider, which means the page body.
   */
  portal: HTMLElement | null | undefined
}

const Context = createContext<LookContext>({
  look: wireLook,
  motion: 'calm',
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

export interface WireworkProps extends ComponentPropsWithoutRef<'div'> {
  look?: Look
  theme?: Theme
  /** Light, dark, or whatever the visitor's system says. */
  mode?: Mode
  /** The visitor's reduced-motion setting always wins over this. */
  motion?: Motion
}

export function Wirework({
  look = wireLook,
  theme = 'ink',
  mode = 'system',
  motion = 'calm',
  style,
  children,
  ...rest
}: WireworkProps) {
  const [portal, setPortal] = useState<HTMLElement | null>(null)
  const reduced = useMedia('(prefers-reduced-motion: reduce)')
  const systemIsDark = useMedia('(prefers-color-scheme: dark)')
  const side = mode === 'system' ? (systemIsDark ? 'dark' : 'light') : mode
  const themeName = typeof theme === 'string' ? theme : 'ink'
  const revision = `${look.name}/${side}/${typeof theme === 'string' ? theme : JSON.stringify(theme)}`
  const value = useMemo<LookContext>(
    () => ({ look, motion: reduced ? 'off' : motion, revision, portal }),
    [look, motion, reduced, revision, portal],
  )
  return (
    <Context value={value}>
      <div
        {...rest}
        data-ww-look={look.name}
        data-ww-theme={themeName}
        data-ww-mode={mode}
        data-ww-motion={value.motion}
        style={{ ...themeStyle(theme), ...style }}
      >
        {children}
        <div ref={setPortal} data-ww-portal="" />
      </div>
    </Context>
  )
}

export const useLook = () => useContext(Context)
