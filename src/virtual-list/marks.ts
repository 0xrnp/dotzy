import { useEffect } from 'react'

const NAME = 'dw-found'

/** One for the page, because the browser knows them by name. */
function registry(): Highlight | null {
  if (typeof Highlight === 'undefined' || !CSS.highlights) return null
  const known = CSS.highlights.get(NAME)
  if (known) return known
  const made = new Highlight()
  CSS.highlights.set(NAME, made)
  return made
}

/**
 * Every place where a text stands inside an element. The text must be in lower case. What we wrote
 * ourselves, such as a number of rows, is `data-unmarked`.
 */
export function rangesOf(root: Element, text: string): Range[] {
  const ranges: Range[] = []
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.parentElement?.closest('[data-unmarked]')) continue
    const inside = node.textContent?.toLowerCase() ?? ''
    for (let at = inside.indexOf(text); at >= 0; at = inside.indexOf(text, at + text.length)) {
      const range = new Range()
      range.setStart(node, at)
      range.setEnd(node, at + text.length)
      ranges.push(range)
    }
  }
  return ranges
}

/**
 * Marks a text wherever it can be seen in an element, without changing the element. A browser that
 * cannot do that still shows which row was found.
 */
export function useMarks(root: () => Element | null, text: string): void {
  // After every render, because other rows may be there now.
  useEffect(() => {
    const element = root()
    const marks = registry()
    if (!text || !element || !marks) return
    // A letter such as İ is longer in lower case, and would move the marks.
    const ranges = rangesOf(element, text).filter(
      (range) => range.toString().toLowerCase() === text,
    )
    for (const range of ranges) marks.add(range)
    return () => {
      for (const range of ranges) marks.delete(range)
    }
  })
}
