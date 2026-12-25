/** Brings the place that sounds into view, a page at a time, until the reader scrolls. */
export class PageTurner {
  readonly #scroll: HTMLElement
  readonly #grid: HTMLElement
  /** Where it scrolls to now, by itself. */
  #to: number | null = null
  /** Where that was the last time. The browser can tell of its last pixel after it is there. */
  #was = Number.NaN
  #far = 0
  #isLeft = true

  constructor(scroll: HTMLElement, grid: HTMLElement) {
    this.#scroll = scroll
    this.#grid = grid
    scroll.addEventListener('scroll', this.#scrolled, { passive: true })
  }

  /** A tune begins, and it may help again. */
  begin(): void {
    this.#to = null
    this.#isLeft = false
  }

  end(): void {
    this.#isLeft = true
  }

  /** `share` is the place on the board from 0 to 1, and `step` the width of one step. */
  show(share: number, step: number, smooth: boolean): void {
    if (this.#isLeft || this.#to !== null) return
    const { scrollLeft, clientWidth, scrollWidth } = this.#scroll
    const most = scrollWidth - clientWidth
    if (most < 2) return
    const wide = this.#grid.scrollWidth
    // The names of the notes stay at the left and hide what is under them.
    const names = scrollWidth - wide
    const at = share * wide
    const from = at - scrollLeft
    if (from >= 0 && from + names + step * wide * 1.2 <= clientWidth) return
    const left = Math.min(most, Math.max(0, at - step * wide * 0.5))
    if (Math.abs(left - scrollLeft) < 2) return
    this.#to = left
    this.#was = left
    this.#far = Math.abs(left - scrollLeft)
    this.#scroll.scrollTo({ left, behavior: smooth ? 'smooth' : 'instant' })
  }

  destroy(): void {
    this.#scroll.removeEventListener('scroll', this.#scrolled)
  }

  readonly #scrolled = () => {
    const { scrollLeft } = this.#scroll
    if (this.#to === null) {
      if (!(Math.abs(scrollLeft - this.#was) < 3)) this.#isLeft = true
      return
    }
    const far = Math.abs(scrollLeft - this.#to)
    // Away from where it was going: that is a finger or a wheel.
    if (far > this.#far + 2) this.#isLeft = true
    this.#far = far
    if (far < 2 || this.#isLeft) this.#to = null
  }
}
