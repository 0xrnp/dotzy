import { Dialog } from '@base-ui/react/dialog'
import { useCallback, useSyncExternalStore } from 'react'

export interface SidebarHandle {
  dialog: ReturnType<typeof Dialog.createHandle>
  /** While this media query matches, the sidebar is a drawer. */
  query: string
}

/** Joins a `Sidebar` to its `SidebarTrigger`. Make it once, outside your components. */
export function createSidebarHandle(query = '(max-width: 767px)'): SidebarHandle {
  return { dialog: Dialog.createHandle(), query }
}

export function useNarrow(query: string | undefined) {
  const watch = useCallback(
    (notify: () => void) => {
      if (!query) return () => {}
      const media = matchMedia(query)
      media.addEventListener('change', notify)
      return () => media.removeEventListener('change', notify)
    },
    [query],
  )
  return useSyncExternalStore(
    watch,
    () => (query ? matchMedia(query).matches : false),
    () => false,
  )
}
