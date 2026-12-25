/**
 * Tells once when an element is no longer where it was, whatever moved it. The browser watches a
 * frame that is exactly as large as the element, and says so as soon as a part of it is outside.
 * That costs nothing while everything is still.
 */
export class Fence {
  readonly #root: HTMLElement
  readonly #element: Element
  readonly #moved: () => void
  #observer: IntersectionObserver | null = null
  #place = ''

  constructor(root: HTMLElement, element: Element, moved: () => void) {
    this.#root = root
    this.#element = element
    this.#moved = moved
  }

  /** Puts the frame where the element is now. */
  set(): void {
    const outer = this.#root.getBoundingClientRect()
    const { left, top, right, bottom } = this.#element.getBoundingClientRect()
    const { clientLeft, clientTop, clientWidth, clientHeight, offsetWidth } = this.#root
    // A margin counts in the pixels of the box, which may be shown larger or smaller.
    const scale = outer.width / (offsetWidth || 1) || 1
    // What cuts off or scrolls its content is as large as the part inside its border.
    const cuts = getComputedStyle(this.#root).overflow !== 'visible'
    const x = cuts ? outer.left + clientLeft * scale : outer.left
    const y = cuts ? outer.top + clientTop * scale : outer.top
    const width = cuts ? clientWidth * scale : outer.width
    const height = cuts ? clientHeight * scale : outer.height
    const margin = [top - y, x + width - right, y + height - bottom, left - x]
      .map((far) => `${-Math.floor(far / scale + 0.01)}px`)
      .join(' ')
    if (margin === this.#place) return
    this.#place = margin
    this.#watch(margin, 1)
  }

  remove(): void {
    this.#observer?.disconnect()
  }

  #watch(rootMargin: string, threshold: number): void {
    this.#observer?.disconnect()
    let first = true
    this.#observer = new IntersectionObserver(
      (entries) => {
        const ratio = entries.at(-1)?.intersectionRatio ?? 1
        if (!first) {
          // The next frame is put up once it has come to rest.
          this.#place = ''
          this.#moved()
          return
        }
        first = false
        // A part of it is cut off already, so any other part is the news.
        if (ratio < threshold && threshold === 1)
          this.#watch(rootMargin, Math.max(1e-6, Math.min(1, ratio)))
      },
      { root: this.#root, rootMargin, threshold },
    )
    this.#observer.observe(this.#element)
  }
}
