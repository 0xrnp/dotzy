import { forget, type Moving, wake } from '../engine/loop'
import { arrange, closest, type Lane, type Place, type Row, samePlace } from './arrange'

interface Point {
  x: number
  y: number
}

/** This close to the edge of what scrolls, in pixels, it scrolls by itself. */
const EDGE = 56
/** Pixels in a second, at the very edge. */
const FASTEST = 900

/** Room around a row that is brought into view, in pixels. */
const NEAR = 12

const px = (n: number) => `${Math.round(n * 100) / 100}px`
const clamp = (n: number, most: number) => Math.min(Math.max(0, most), Math.max(0, n))

interface Edges {
  left: number
  top: number
  right: number
  bottom: number
}

/** The part of one that is inside of another. What scrolls further out sees no more than that. */
const clip = (inner: Edges, outer: Edges): Edges => ({
  left: Math.min(outer.right, Math.max(inner.left, outer.left)),
  top: Math.min(outer.bottom, Math.max(inner.top, outer.top)),
  right: Math.max(outer.left, Math.min(inner.right, outer.right)),
  bottom: Math.max(outer.top, Math.min(inner.bottom, outer.bottom)),
})

/** What can be seen of something that scrolls. */
const edges = (element: Element): Edges =>
  element === document.scrollingElement
    ? { left: 0, top: 0, right: innerWidth, bottom: innerHeight }
    : element.getBoundingClientRect()

/** What scrolls around an element, from the inside out. */
function scrollers(element: Element): Element[] {
  const found: Element[] = []
  for (let at = element.parentElement; at; at = at.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(at)
    if (/auto|scroll/.test(overflowX + overflowY) && at !== document.body) found.push(at)
  }
  const page = document.scrollingElement
  return page && !found.includes(page) ? [...found, page] : found
}

/**
 * Moves rows over the page while one of them is held. Nothing changes its place in the document
 * until the row is put down, so focus, scroll positions and the pointer stay as they are.
 */
export class Sorter implements Moving {
  #root: HTMLElement | null = null
  #slot: HTMLElement | null = null
  #lanes: Lane[] = []
  readonly #rows = new Map<string, HTMLElement>()
  readonly #lists = new Map<string, HTMLElement>()
  /** Where rows were, so that they can go from there to where they are now. */
  #places = new Map<string, Point>()
  #seen: Map<string, Point> | null = null
  /** The row that lies over the others. */
  #top: string | null = null
  #held: { key: string; to: Place } | null = null
  #drag: { at: Point; from: Point; grip: Point; around: Element[]; sideways: boolean } | null = null
  /** Called when scrolling brought the held row over another place. */
  onScrolled: () => void = () => {}

  attach(root: HTMLElement, slot: HTMLElement): () => void {
    this.#root = root
    this.#slot = slot
    // In another width rows stand at other places, and must not come flying from the old ones.
    const observer = new ResizeObserver(() => {
      this.#measure()
      if (this.#held) this.hold(this.#held.key, this.#held.to)
      else this.#places = this.#layout()
    })
    observer.observe(root)
    return () => {
      observer.disconnect()
      forget(this)
      this.#root = null
      this.#slot = null
    }
  }

  /** Shows a row as held over a place, and makes room there. */
  hold(key: string, to: Place): void {
    this.#measure()
    const known = this.#held?.to ?? null
    this.#held = { key, to }
    this.#raise(key)
    const { tops, slot } = arrange(this.#lanes, key, to)
    for (const { rows } of this.#lanes) {
      for (const row of rows) {
        const top = tops.get(row.key)
        if (top !== undefined) this.#shift(row.key, 0, top - row.top)
      }
    }
    const own = this.#row(key)
    if (!slot || !own || !this.#slot) return
    if (!this.#drag) {
      this.#shift(key, slot.left - own.left, slot.top - own.top)
      if (known !== null && !samePlace(known, to)) this.#reveal(slot)
    }
    this.#slot.style.setProperty('translate', `${px(slot.left)} ${px(slot.top)}`)
    this.#slot.style.width = px(slot.width || own.width)
    this.#slot.style.height = px(slot.height)
    const home = this.#lanes.find(({ rows }) => rows.includes(own))
    for (const [name, list] of this.#lists) {
      const more = name === to.list && name !== home?.key
      if (more) list.style.setProperty('--dz-sort-room', px(own.height + (home?.gap ?? 0)))
      else list.style.removeProperty('--dz-sort-room')
    }
  }

  /** The pointer took hold of a row. */
  take(key: string, from: Point, sideways: boolean): void {
    const row = this.#rows.get(key) ?? this.#find(key)
    if (!row) return
    const box = row.getBoundingClientRect()
    const grip = { x: from.x - box.left, y: from.y - box.top }
    this.#drag = { at: from, from, grip, around: scrollers(row), sideways }
    wake(this)
  }

  /** The pointer is somewhere else. Returns the place it is closest to now. */
  follow(at: Point, allows: (list: string) => boolean): Place | null {
    const { key } = this.#held ?? {}
    const own = key === undefined ? undefined : this.#row(key)
    if (!this.#drag || !this.#root || !own) return null
    this.#drag.at = at
    const box = this.#root.getBoundingClientRect()
    const { grip, sideways } = this.#drag
    const over = {
      ...own,
      left: sideways
        ? clamp(at.x - box.left - grip.x, this.#root.clientWidth - own.width)
        : own.left,
      top: clamp(at.y - box.top - grip.y, this.#root.clientHeight - own.height),
    }
    this.#shift(own.key, over.left - own.left, over.top - own.top)
    return closest(this.#lanes, own.key, over, allows)
  }

  at(): Point | null {
    return this.#drag?.at ?? null
  }

  /** Remembers where every row is seen, right before their order changes. */
  letGo(): void {
    this.#drag = null
    forget(this)
    const box = this.#root?.getBoundingClientRect()
    if (!box) return
    this.#seen = new Map(
      [...this.#rows].map(([key, row]) => {
        const { left, top } = row.getBoundingClientRect()
        return [key, { x: left - box.left, y: top - box.top }]
      }),
    )
  }

  /** Nothing is held. Rows that were somewhere else before go to their places from there. */
  rest(): void {
    this.#held = null
    this.#measure()
    for (const list of this.#lists.values()) list.style.removeProperty('--dz-sort-room')
    const before = this.#seen ?? this.#places
    this.#places = this.#layout()
    this.#seen = null
    const moved: HTMLElement[] = []
    for (const [key, { x, y }] of this.#places) {
      const row = this.#rows.get(key)
      const was = before.get(key)
      if (!row) continue
      if (was && Math.hypot(was.x - x, was.y - y) > 0.5) {
        row.style.transition = 'none'
        this.#shift(key, was.x - x, was.y - y)
        moved.push(row)
      } else this.#shift(key, 0, 0)
    }
    if (moved.length === 0) return
    // The browser has to see them at the old place first.
    this.#root?.getBoundingClientRect()
    for (const row of moved) {
      row.style.removeProperty('transition')
      row.style.removeProperty('translate')
    }
  }

  /** Brings a row into view, at the place it has now. */
  show(key: string): void {
    const row = this.#row(key)
    if (row) this.#reveal(row)
  }

  /** Scrolls while the pointer is held near an edge. */
  step(dt: number): boolean {
    if (!this.#drag || !this.#root) return false
    const { at, from, around } = this.#drag
    let own: Edges = this.#root.getBoundingClientRect()
    let scrolled = false
    for (const element of around) {
      const box = edges(element)
      // Only as far as it was moved that way, so a row that is taken at the edge stays there.
      const push = (now: number, start: number, low: number, high: number) => {
        const back = Math.min(EDGE, low + EDGE - now, start - now)
        const on = Math.min(EDGE, now - high + EDGE, now - start)
        return ((back > 0 ? -back : Math.max(0, on)) / EDGE) * FASTEST * dt
      }
      // And no further than the lists go.
      const within = (by: number, before: number, after: number) =>
        Math.max(Math.min(0, before), Math.min(Math.max(0, after), by))
      const { scrollTop, scrollLeft } = element
      const down = within(
        push(at.y, from.y, box.top, box.bottom),
        own.top - box.top - EDGE,
        own.bottom - box.bottom + EDGE,
      )
      const right = this.#drag.sideways
        ? within(
            push(at.x, from.x, box.left, box.right),
            own.left - box.left,
            own.right - box.right,
          )
        : 0
      own = clip(own, box)
      if (down === 0 && right === 0) continue
      // Not `scrollBy`, which a page may have made smooth.
      element.scrollTo({ top: scrollTop + down, left: scrollLeft + right, behavior: 'instant' })
      scrolled ||= element.scrollTop !== scrollTop || element.scrollLeft !== scrollLeft
    }
    if (scrolled) this.onScrolled()
    return true
  }

  /** Moved with keys, a row could leave the part of the page that is in view. */
  #reveal({ left, top, width, height }: Omit<Row, 'key'>): void {
    if (!this.#root) return
    const inner: Edges[] = []
    for (const element of scrollers(this.#root)) {
      const root = this.#root.getBoundingClientRect()
      const box = edges(element)
      const x = root.left + left
      const y = root.top + top
      const around = {
        left: x - NEAR,
        top: y - NEAR,
        right: x + width + NEAR,
        bottom: y + height + NEAR,
      }
      const row = inner.reduce(clip, around)
      const over = (start: number, end: number, low: number, high: number) =>
        start < low ? start - low : Math.max(0, Math.min(start - low, end - high))
      const down = over(row.top, row.bottom, box.top, box.bottom)
      const right = over(row.left, row.right, box.left, box.right)
      if (down !== 0 || right !== 0) {
        element.scrollBy({ top: down, left: right, behavior: 'instant' })
      }
      inner.push(box)
    }
  }

  #find(key: string): HTMLElement | undefined {
    this.#measure()
    return this.#rows.get(key)
  }

  #row(key: string): Row | undefined {
    for (const { rows } of this.#lanes) {
      const row = rows.find((one) => one.key === key)
      if (row) return row
    }
  }

  #layout(): Map<string, Point> {
    return new Map(
      this.#lanes.flatMap(({ rows }) =>
        rows.map(({ key, left, top }) => [key, { x: left, y: top }]),
      ),
    )
  }

  /** The sizes and places on the page, whatever is moved over it. */
  #measure(): void {
    this.#rows.clear()
    this.#lists.clear()
    const own = (element: Element) => element.closest('[data-sort-root]') === this.#root
    const lists = [...(this.#root?.querySelectorAll<HTMLElement>('[data-sort-list]') ?? [])]
    this.#lanes = lists.filter(own).map((list) => {
      const name = list.dataset.sortList ?? ''
      this.#lists.set(name, list)
      const rows = [...list.children].flatMap((row) => {
        const key = row instanceof HTMLElement ? row.dataset.sortRow : undefined
        if (key === undefined || !(row instanceof HTMLElement)) return []
        this.#rows.set(key, row)
        const { offsetLeft: left, offsetTop: top, offsetWidth: width, offsetHeight: height } = row
        return [{ key, left, top, width, height }]
      })
      const style = getComputedStyle(list)
      return {
        key: name,
        left: list.offsetLeft,
        top: list.offsetTop,
        width: list.offsetWidth,
        height: list.offsetHeight,
        start: rows[0]?.top ?? list.offsetTop + (Number.parseFloat(style.paddingTop) || 0),
        gap: Number.parseFloat(style.rowGap) || 0,
        rows,
      }
    })
  }

  #raise(key: string): void {
    if (this.#top !== null && this.#top !== key) {
      this.#rows.get(this.#top)?.style.removeProperty('z-index')
    }
    this.#top = key
    this.#rows.get(key)?.style.setProperty('z-index', '1')
  }

  #shift(key: string, x: number, y: number): void {
    const style = this.#rows.get(key)?.style
    if (Math.abs(x) < 0.01 && Math.abs(y) < 0.01) style?.removeProperty('translate')
    else style?.setProperty('translate', `${px(x)} ${px(y)}`)
  }
}
