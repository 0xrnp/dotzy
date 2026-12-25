import { knownLocale } from './known-locale'
import { useDotzy } from './provider'
import { useLive } from './use-live'

/**
 * How to write numbers and dates: as the component asks, or else the page, or else as the visitor
 * does. A server does not know its visitors, so its HTML and the first render are in English.
 */
export function useLocale(own?: string): string | undefined {
  const { locale } = useDotzy()
  const live = useLive()
  return knownLocale(own) ?? locale ?? (live ? undefined : 'en-GB')
}
