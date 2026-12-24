/** The browser applies `accept` only to its file dialog, so dropped files need this. */
export function isAccepted(file: File, accept: string | undefined): boolean {
  const rules = (accept ?? '')
    .split(',')
    .map((rule) => rule.trim().toLowerCase())
    .filter(Boolean)
  if (!rules.length) return true
  const name = file.name.toLowerCase()
  const type = file.type.toLowerCase()
  return rules.some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule)
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1))
    return type === rule
  })
}

export function formatSize(bytes: number, locale: string | undefined): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte'] as const
  let size = bytes
  let unit = 0
  while (size >= 999.95 && unit < units.length - 1) {
    size /= 1000
    unit++
  }
  return new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: units[unit],
    unitDisplay: unit === 0 ? 'long' : 'short',
    maximumFractionDigits: 1,
  }).format(size)
}

const TAIL = 10

/** Splits a name so that CSS can cut the head and keep the end, with its extension. */
export function splitName(name: string): [head: string, tail: string] {
  const letters = Array.from(name)
  const cut = Math.max(0, letters.length - TAIL)
  return [letters.slice(0, cut).join(''), letters.slice(cut).join('')]
}
