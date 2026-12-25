export type Part = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/** Where the words in an element can be seen on the screen, line by line. */
export function linesIn(box: HTMLElement): Part[] {
  const all: Part = {
    left: Number.NEGATIVE_INFINITY,
    top: Number.NEGATIVE_INFINITY,
    right: Number.POSITIVE_INFINITY,
    bottom: Number.POSITIVE_INFINITY,
  }
  const inside = (a: Part, b: Part): Part => ({
    left: Math.max(a.left, b.left),
    top: Math.max(a.top, b.top),
    right: Math.min(a.right, b.right),
    bottom: Math.min(a.bottom, b.bottom),
  })
  const windows = new Map<Element, Part>([[box, all]])
  /** What scrolls shows only a part of what is in it. */
  const windowOf = (element: Element | null): Part => {
    if (!element) return all
    const known = windows.get(element)
    if (known) return known
    const around = windowOf(element.parentElement)
    const cuts = /auto|scroll|hidden|clip/.test(getComputedStyle(element).overflow)
    const found = cuts ? inside(around, element.getBoundingClientRect()) : around
    windows.set(element, found)
    return found
  }
  const range = document.createRange()
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const lines: Part[] = []
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (!node.nodeValue?.trim()) continue
    range.selectNodeContents(node)
    for (const line of range.getClientRects()) {
      const seen = inside(line, windowOf(node.parentElement))
      if (seen.left < seen.right && seen.top < seen.bottom) lines.push(seen)
    }
  }
  return lines
}

/** Milliseconds between two reads that nobody waits for, at the least. */
const READ_EVERY = 250

/**
 * Tells when the words in an element may be elsewhere, so that a drawing behind them can step back.
 * `read` runs in a frame of its own, because many things can change at once.
 */
export class WordWatch {
  readonly #box: HTMLElement
  readonly #read: () => void
  readonly #changes: MutationObserver
  readonly #resize = new ResizeObserver(() => this.now())
  readonly #scrolled = () => this.now()
  #request = 0
  #timer: ReturnType<typeof setTimeout> | undefined
  #last = Number.NEGATIVE_INFINITY
  #ended = false

  /** Changes in `canvas` are those of the drawing itself. */
  constructor(box: HTMLElement, canvas: HTMLElement, read: () => void) {
    this.#box = box
    this.#read = read
    this.#changes = new MutationObserver((changes) => {
      if (changes.some(({ target }) => !canvas.contains(target))) this.#later()
    })
    this.#changes.observe(box, {
      childList: true,
      characterData: true,
      subtree: true,
      // Words are also shown, hidden and moved without another text, as in tabs.
      attributeFilter: ['hidden', 'open', 'class', 'style'],
    })
    this.#resize.observe(box)
    box.addEventListener('scroll', this.#scrolled, { capture: true, passive: true })
    // Text has another width once its font is there.
    void document.fonts?.ready.then(() => this.now())
  }

  now(): void {
    if (this.#ended || this.#request !== 0) return
    clearTimeout(this.#timer)
    this.#timer = undefined
    this.#request = requestAnimationFrame(() => {
      this.#request = 0
      this.#last = performance.now()
      this.#read()
    })
  }

  /** Not in every frame, because what moves inside may change its style in every frame. */
  #later(): void {
    if (this.#timer !== undefined) return
    const wait = this.#last + READ_EVERY - performance.now()
    if (wait > 0) this.#timer = setTimeout(() => this.now(), wait)
    else this.now()
  }

  destroy(): void {
    this.#ended = true
    clearTimeout(this.#timer)
    cancelAnimationFrame(this.#request)
    this.#box.removeEventListener('scroll', this.#scrolled, { capture: true })
    this.#changes.disconnect()
    this.#resize.disconnect()
  }
}
