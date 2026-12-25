/**
 * A locale that `Intl` can take, or `undefined`. It throws on any other, such as the `en_US` of many
 * servers, and that would take the page down.
 */
export function knownLocale(locale: string | undefined): string | undefined {
  if (locale === undefined) return undefined
  try {
    return Intl.getCanonicalLocales(locale.replaceAll('_', '-'))[0]
  } catch {
    return undefined
  }
}
