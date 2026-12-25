import { DotBoard } from '../dot-board'
import { smooth } from '../engine/painters/shared'
import type { Motion, Tone } from '../engine/wire'
import { behind, type DotFieldPattern, lift, RING_SECONDS, ringLift } from './pattern'

/** Pixels around the pointer that answer to it. */
const REACH = 120
const MOST_RINGS = 4
/** Pixels between two dots, at the least. With none at all there would be no end of dots. */
const CLOSEST = 4

const QUIET = { size: 0.13, strength: 0.32 }
/** Behind text a dot is never more than this, whatever happens around it. */
const BEHIND_TEXT = { size: 0.1, strength: 0.13 }

export interface FieldLook {
  pattern: DotFieldPattern
  gap: number
  color: Tone
}

interface Ring {
  x: number
  y: number
  age: number
}

type Part = Pick<DOMRect, 'left' | 'top' | 'right' | 'bottom'>

/** Where the words in an element can be seen on the screen, line by line. */
function linesIn(box: HTMLElement): Part[] {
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

/** A field of dots behind something. */
export class FieldStage {
  readonly #box: HTMLElement
  readonly #canvas: HTMLCanvasElement
  readonly #board: DotBoard
  readonly #resize = new ResizeObserver(() => this.#fit())
  readonly #words = new MutationObserver((changes) => {
    if (changes.some(({ target }) => target !== this.#canvas)) this.#fit()
  })
  readonly #scrolled = () => this.#fit()
  #look: FieldLook
  #text = new Uint8Array(0)
  #gap = 1
  #time = 0
  #pointer: { x: number; y: number } | null = null
  /** Where the swell is. It follows the pointer a little late. */
  #at = { x: 0, y: 0 }
  #strength = 0
  #rings: Ring[] = []
  #stale = true
  #request = 0

  constructor(box: HTMLElement, canvas: HTMLCanvasElement, look: FieldLook, motion: Motion) {
    this.#box = box
    this.#canvas = canvas
    this.#look = look
    this.#board = new DotBoard(canvas, {
      columns: 1,
      rows: 1,
      gap: CLOSEST,
      motion,
      onStep: (dt, now) => this.#step(dt, now),
      onScreen: () => this.#fit(),
    })
    this.#resize.observe(box)
    this.#words.observe(box, {
      childList: true,
      characterData: true,
      subtree: true,
      // Words are also shown, hidden and moved without another text, as in tabs.
      attributeFilter: ['hidden', 'open', 'class', 'style'],
    })
    box.addEventListener('scroll', this.#scrolled, { capture: true, passive: true })
    // Text has another width once its font is there.
    void document.fonts?.ready.then(() => this.#fit())
  }

  setLook(look: FieldLook): void {
    this.#look = look
    this.#fit()
  }

  setMotion(motion: Motion): void {
    this.#stale = true
    this.#board.update({ motion })
  }

  refresh(revision: string): void {
    this.#board.refresh(revision)
  }

  point(at: { x: number; y: number } | null): void {
    // It appears where the pointer is, and does not fly there from where it last was.
    if (at && this.#strength < 0.02) this.#at = this.#inside(at)
    this.#pointer = at
    this.#board.wake()
  }

  press(at: { x: number; y: number }): void {
    this.#rings = [...this.#rings.slice(1 - MOST_RINGS), { ...this.#inside(at), age: 0 }]
    this.#board.wake()
  }

  destroy(): void {
    cancelAnimationFrame(this.#request)
    this.#box.removeEventListener('scroll', this.#scrolled, { capture: true })
    this.#resize.disconnect()
    this.#words.disconnect()
    this.#board.destroy()
  }

  #inside({ x, y }: { x: number; y: number }) {
    const { left, top } = this.#canvas.getBoundingClientRect()
    return { x: x - left, y: y - top }
  }

  /** Waits a frame, because many things can change at once. */
  #fit(): void {
    cancelAnimationFrame(this.#request)
    this.#request = requestAnimationFrame(() => {
      const { clientWidth: width, clientHeight: height } = this.#box
      if (width === 0 || height === 0) return
      const gap = Math.max(CLOSEST, this.#look.gap)
      const columns = Math.max(1, Math.floor(width / gap))
      const rows = Math.max(1, Math.floor(height / gap))
      this.#board.update({ columns, rows, gap })
      const { style, offsetWidth, offsetHeight } = this.#canvas
      this.#gap = offsetWidth / columns || gap
      // The same room on both sides, on whole pixels so that the dots stay sharp.
      style.left = `${Math.round((width - offsetWidth) / 2)}px`
      style.top = `${Math.round((height - offsetHeight) / 2)}px`
      const { left, top } = this.#canvas.getBoundingClientRect()
      const grid = { left, top, columns, rows, gap: this.#gap }
      this.#text = behind(linesIn(this.#box), grid)
      this.#stale = true
      this.#board.wake()
    })
  }

  #step(dt: number, motion: Motion): boolean {
    const { pattern, color } = this.#look
    const moves = motion === 'lively' && pattern !== 'still'
    if (moves) this.#time += dt
    const off = motion === 'off'

    const wanted = this.#pointer && !off ? 1 : 0
    const before = this.#strength
    this.#strength += (wanted - this.#strength) * (off ? 1 : 1 - Math.exp(-dt * (wanted ? 9 : 4)))
    if (Math.abs(wanted - this.#strength) < 0.01) this.#strength = wanted
    let follows = false
    if (this.#pointer) {
      const to = this.#inside(this.#pointer)
      const [dx, dy] = [to.x - this.#at.x, to.y - this.#at.y]
      follows = Math.hypot(dx, dy) > 0.4
      const share = 1 - Math.exp(-dt * 12)
      this.#at = { x: this.#at.x + dx * share, y: this.#at.y + dy * share }
    }
    const hadRings = this.#rings.length > 0
    for (const ring of this.#rings) ring.age += dt
    this.#rings = off ? [] : this.#rings.filter(({ age }) => age < RING_SECONDS)

    const busy = moves || follows || hadRings || this.#strength !== before
    if (busy || this.#stale) this.#draw(this.#board.tone(color), pattern)
    this.#stale = false
    return busy
  }

  #draw(paint: number, pattern: DotFieldPattern): void {
    const { columns, next } = this.#board
    const { size, strength, tone } = next
    const gap = this.#gap
    const time = this.#time
    const swell = this.#strength
    const { x: atX, y: atY } = this.#at
    for (let dot = 0; dot < size.length; dot++) {
      const column = dot % columns
      const row = (dot - column) / columns
      tone[dot] = paint
      if (this.#text[dot] === 1) {
        size[dot] = BEHIND_TEXT.size
        strength[dot] = BEHIND_TEXT.strength
        continue
      }
      const x = (column + 0.5) * gap
      const y = (row + 0.5) * gap
      const slow = lift(pattern, column, row, time) * 0.5
      let near = 0
      if (swell > 0) near = smooth(1 - Math.hypot(x - atX, y - atY) / REACH) * swell
      for (const ring of this.#rings)
        near = Math.max(near, ringLift(Math.hypot(x - ring.x, y - ring.y), ring.age))
      const up = Math.min(1, slow + near)
      size[dot] = QUIET.size + up * 0.24
      strength[dot] = QUIET.strength + up * 0.5
    }
    this.#board.go()
  }
}
