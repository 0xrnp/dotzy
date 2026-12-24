import {
  type ComponentPropsWithoutRef,
  createContext,
  useContext,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import type { Motion } from '../engine/wire'
import { type Look, wireLook } from './look'
import { type Theme, themeStyle } from './theme'
import './tokens.css'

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

const QUERY = '(prefers-reduced-motion: reduce)'
function watchReducedMotion(notify: () => void) {
  const query = matchMedia(QUERY)
  query.addEventListener('change', notify)
  return () => query.removeEventListener('change', notify)
}

export interface WireworkProps extends ComponentPropsWithoutRef<'div'> {
  look?: Look
  theme?: Theme
  /** The visitor's reduced-motion setting always wins over this. */
  motion?: Motion
}

export function Wirework({
  look = wireLook,
  theme = 'night',
  motion = 'calm',
  style,
  children,
  ...rest
}: WireworkProps) {
  const [portal, setPortal] = useState<HTMLElement | null>(null)
  const reduced = useSyncExternalStore(
    watchReducedMotion,
    () => matchMedia(QUERY).matches,
    () => false,
  )
  const themeName = typeof theme === 'string' ? theme : 'custom'
  const revision = `${look.name}/${typeof theme === 'string' ? theme : JSON.stringify(theme)}`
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
