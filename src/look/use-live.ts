import { useSyncExternalStore } from 'react'

const never = () => () => {}

/**
 * False in server HTML and until React takes over, true after. What needs scripts is drawn only
 * when true, so a page without them shows everything and no dead buttons.
 */
export const useLive = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  )
