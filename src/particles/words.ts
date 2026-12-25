import { smooth } from '../engine/painters/shared'

export type Part = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

const inside = (a: Part, b: Part): Part => ({
  left: Math.max(a.left, b.left),
  top: Math.max(a.top, b.top),
  right: Math.min(a.right, b.right),
  bottom: Math.min(a.bottom, b.bottom),
})

/** Where the words in an element can be seen on the screen, line by line. */
export function linesIn(box: HTMLElement): Part[] {
  const windows = new Map<Element, Part>()
  /** What scrolls shows only a part of what is in it. */
  const windowOf = (element: Element): Part => {
    const known = windows.get(element)
    if (known) return known
    const around =
      element === box || !element.parentElement
        ? box.getBoundingClientRect()
        : windowOf(element.parentElement)
    const cuts = /auto|scroll|hidden|clip/.test(getComputedStyle(element).overflow)
    const found = cuts ? inside(around, element.getBoundingClientRect()) : around
    windows.set(element, found)
    return found
  }
  const range = document.createRange()
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT)
  const lines: Part[] = []
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (!node.nodeValue?.trim() || !node.parentElement) continue
    range.selectNodeContents(node)
    for (const line of range.getClientRects()) {
      const seen = inside(line, windowOf(node.parentElement))
      if (seen.left < seen.right && seen.top < seen.bottom) lines.push(seen)
    }
  }
  return lines
}

/** Pixels from one number to the next. */
const CELL = 8
/** Pixels around a line of words where dots are as quiet as behind it, and where they are not at all. */
const NEAR = 4
const FAR = 34

/** How loud a dot may be at each place: 0 behind words, 1 away from them, and slowly in between. */
export class Hush {
  #columns = 0
  #rows = 0
  #loud = new Float32Array(0)

  constructor(lines: readonly Part[], { left, top, right, bottom }: Part) {
    if (lines.length === 0) return
    this.#columns = Math.ceil((right - left) / CELL)
    this.#rows = Math.ceil((bottom - top) / CELL)
    this.#loud = new Float32Array(this.#columns * this.#rows).fill(1)
    for (const line of lines) {
      const from = Math.max(0, Math.floor((line.left - left - FAR) / CELL))
      const to = Math.min(this.#columns - 1, Math.floor((line.right - left + FAR) / CELL))
      const last = Math.min(this.#rows - 1, Math.floor((line.bottom - top + FAR) / CELL))
      for (let row = Math.max(0, Math.floor((line.top - top - FAR) / CELL)); row <= last; row++) {
        const y = top + (row + 0.5) * CELL
        const dy = Math.max(0, line.top - y, y - line.bottom)
        for (let column = from; column <= to; column++) {
          const x = left + (column + 0.5) * CELL
          const dx = Math.max(0, line.left - x, x - line.right)
          const loud = smooth((Math.sqrt(dx * dx + dy * dy) - NEAR) / (FAR - NEAR))
          const cell = row * this.#columns + column
          if (loud < (this.#loud[cell] ?? 1)) this.#loud[cell] = loud
        }
      }
    }
  }

  at(x: number, y: number): number {
    const column = Math.floor(x / CELL)
    const row = Math.floor(y / CELL)
    if (column < 0 || row < 0 || column >= this.#columns || row >= this.#rows) return 1
    return this.#loud[row * this.#columns + column] ?? 1
  }
}
