export interface Span {
  /** Months since the year 0. */
  from: number
  /** The month it ended in, which does not count as one of its months. */
  to: number
}

/** `2024-03`, `2024-03-18` or only `2024`, which counts from January. */
export function readMonth(date: string): number | null {
  const parts = /^(\d{4})(?:-(\d{2}))?/.exec(date)
  if (!parts) return null
  const month = Number(parts[2] ?? 1) - 1
  return month < 0 || month > 11 ? null : Number(parts[1]) * 12 + month
}

export const monthOf = (date: Date) => date.getFullYear() * 12 + date.getMonth()

/** Months that both have. One that ends in the month the other starts is a handover, not an overlap. */
export const shared = (a: Span, b: Span) =>
  Math.max(0, Math.min(a.to, b.to) - Math.max(a.from, b.from))

export function describeMonths(count: number): string {
  const years = Math.floor(count / 12)
  const months = count % 12
  const words = [
    years > 0 && `${years} ${years === 1 ? 'year' : 'years'}`,
    months > 0 && `${months} ${months === 1 ? 'month' : 'months'}`,
  ].filter(Boolean)
  return words.join(' ') || 'less than a month'
}
