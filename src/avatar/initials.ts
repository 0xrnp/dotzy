const segmenter = new Intl.Segmenter()

/** The first character as a reader sees it, with its marks. */
const first = (text: string) =>
  segmenter.segment(text)[Symbol.iterator]().next().value?.segment ?? ''

/** First characters of the first and last word. One-word names give one. */
export function initials(name: string): string {
  const words = name
    .split(/\s+/)
    .map((word) => word.replace(/^[^\p{L}\p{N}]+/u, ''))
    .filter(Boolean)
  const [head, ...others] = words
  if (head === undefined) return first(name.trim()) || '?'
  const tail = others.at(-1)
  return (first(head) + (tail ? first(tail) : '')).toLocaleUpperCase()
}
