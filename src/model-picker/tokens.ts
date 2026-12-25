/**
 * 200K and 1M, as everyone writes the size of a context. `Intl` would shorten it in the way of each
 * country, and a million is 10L in India.
 */
export function shortTokens(count: number, locale: string | undefined): string {
  const [size, unit] = count >= 999_500 ? [1_000_000, 'M'] : count >= 1000 ? [1000, 'K'] : [1, '']
  const value = count / size
  const digits = value < 10 ? 1 : 0
  return `${value.toLocaleString(locale, { maximumFractionDigits: digits })}${unit}`
}
