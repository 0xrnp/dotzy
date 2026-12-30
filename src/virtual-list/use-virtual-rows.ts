import {
  type FocusEvent,
  type KeyboardEvent,
  useCallback,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
} from 'react'
import { useFollow } from '../scroll-area/follow'
import { Heights } from './heights'

export type VirtualListAlign = 'start' | 'center' | 'end' | 'nearest'

/** What stays where it is on the screen when anything above it changes. */
type Anchor =
  | { key: string; align: 'start' | 'center' | 'end' }
  /**
   * `after` are the rows below it, in case it is taken away. With `end` the reader is below the
   * last row, at the very end.
   */
  | { key: string; from: number; after: readonly string[]; end?: boolean }

/** Rows this close to the view are ready before they are in it, in pixels. */
const AROUND = 400
/** The height of the view before it is known. */
const UNKNOWN = 480
const HALF = 0.5
const FOCUSABLE = 'a[href], button, input, select, textarea, [tabindex]'
/** After this many milliseconds without moving, the reader has stopped scrolling. */
const RESTS = 140

interface VirtualRowsOptions<Item> {
  items: readonly Item[]
  itemKey: (item: Item, index: number) => string | number
  /** A usual row in pixels. */
  estimateHeight: number
  follow?: boolean | undefined
}

/**
 * Rows of a `ScrollArea`, of which only those in view are on the page. Put `list` on the element
 * that holds them, and `data-key` on each of them.
 */
export function useVirtualRows<Item>({
  items,
  itemKey,
  estimateHeight,
  follow = false,
}: VirtualRowsOptions<Item>) {
  const [rows] = useState(() => new Heights<Item>())
  rows.sync(items, itemKey, Math.max(1, estimateHeight))

  const [range, setRange] = useState<readonly [number, number]>(() => [
    0,
    Math.ceil((UNKNOWN + AROUND) / Math.max(1, estimateHeight)),
  ])
  const [, measured] = useReducer((n: number) => n + 1, 0)
  const [held, setHeld] = useState<string | null>(null)
  const anchor = useRef<Anchor | null>(null)
  const width = useRef(0)
  /**
   * How far the rows are moved instead of the scroll position. Setting that while the reader scrolls
   * would stop a swipe or a smooth scroll halfway, so it waits until they stop.
   */
  const shift = useRef(0)
  const scrolling = useRef(false)
  /** The scroll position that `anchor` belongs to. */
  const seen = useRef(0)
  const watch = useRef<{ observer: ResizeObserver; rows: Set<Element> } | null>(null)

  /** What stands below the rows. */
  const below = useRef<HTMLDivElement>(null)

  /** A row that gets the focus as soon as it is on the page. */
  const wanted = useRef<string | null>(null)

  const {
    content: list,
    box,
    following,
    away,
    follow: toEnd,
    release,
  } = useFollow<HTMLElement>({ enabled: follow })

  /** The rows around what is in view now. */
  const show = useCallback(() => {
    const view = box()
    if (!view) return
    const high = view.clientHeight || UNKNOWN
    const top = view.scrollTop - shift.current
    const from = rows.at(top - AROUND)
    const to = rows.at(top + high + AROUND) + 1
    setRange((old) => (old[0] === from && old[1] === to ? old : [from, to]))
  }, [box, rows])

  /** Remembers what the reader is looking at. */
  const hold = useCallback(
    (top = false) => {
      const view = box()
      if (!view) return
      const { scrollTop, clientHeight, scrollHeight } = view
      seen.current = scrollTop
      const last = rows.count - 1
      const still = shift.current === 0
      // At the very top new rows are what the reader came for, and browsers do the same.
      if (last < 0 || (still && scrollTop <= 0)) {
        anchor.current = null
        return
      }
      // There is no more way to scroll up, so the position has to be put right now.
      if (scrollTop <= 0) scrolling.current = false
      if (!top && still && scrollHeight - clientHeight - scrollTop <= 1) {
        const key = rows.keys[last] ?? ''
        const from = rows.offset(last) - scrollTop
        // A last row that is higher than the view has no place for its top there.
        const beyond = below.current?.offsetHeight || rows.height(last) > clientHeight
        anchor.current = beyond ? { key, from, after: [], end: true } : { key, align: 'end' }
        return
      }
      const above = scrollTop - shift.current
      const at = rows.at(above + HALF)
      anchor.current = {
        key: rows.keys[at] ?? '',
        from: rows.offset(at) - above,
        after: rows.keys.slice(at + 1, at + 60),
      }
    },
    [box, rows],
  )

  /** Scrolls so that it stands where it stood. */
  const settle = useCallback(
    (follows = following) => {
      const view = box()
      const now = anchor.current
      if (!view) return
      const high = view.clientHeight
      const more = below.current?.offsetHeight ?? 0
      const all = rows.total + more
      // The browser scrolls first and tells later. A list that got shorter moves by itself.
      const shorter = seen.current > view.scrollHeight - high
      const moved = shorter ? 0 : view.scrollTop - seen.current
      let top: number | null = null
      const atLast = now !== null && rows.indexOf(now.key) === rows.count - 1
      if (follows) top = all - high
      else if (now && 'align' in now) {
        const at = rows.indexOf(now.key)
        const room = high - rows.height(at)
        const above = { start: 0, center: room / 2, end: room }[now.align]
        if (more > 0 && atLast && now.align === 'end') top = all - high
        else if (at >= 0) top = rows.offset(at) - Math.max(0, above)
      } else if (now?.end && atLast) {
        top = all - high
      } else if (now) {
        const next = [now.key, ...now.after].find((key) => rows.indexOf(key) >= 0)
        if (next !== undefined) top = rows.offset(rows.indexOf(next)) - now.from
      }
      if (top !== null && !follows) top += moved
      top = Math.max(0, Math.min(top ?? view.scrollTop, all - high))
      const off = view.scrollTop - top
      const waits = scrolling.current && !follows && now !== null && 'from' in now
      if (!waits && Math.abs(off) > HALF) view.scrollTop = top
      const next = waits ? off : 0
      if (Math.abs(next - shift.current) > HALF || (next === 0 && shift.current !== 0)) {
        shift.current = next
        measured()
      }
      if (moved === 0) seen.current = view.scrollTop
      else hold()
      show()
    },
    [box, rows, following, hold, show],
  )

  const scrollTo = useCallback(
    (index: number, align: VirtualListAlign = 'start') => {
      const view = box()
      const at = Math.min(rows.count - 1, Math.max(0, Math.round(index)))
      const key = rows.keys[at]
      if (!view || key === undefined) return
      let place = align
      if (place === 'nearest') {
        const top = rows.offset(at) + shift.current - view.scrollTop
        if (top < 0) place = 'start'
        else if (top + rows.height(at) > view.clientHeight) place = 'end'
        else return
      }
      release()
      anchor.current = { key, align: place }
      // `following` is still the old value here, and one step to the end would begin it again.
      settle(false)
    },
    [box, rows, release, settle],
  )
  // Before the browser paints, so that no row is ever seen in a wrong place.
  useLayoutEffect(() => {
    const seen = watch.current
    let changed = false
    for (const row of list.current?.children ?? []) {
      const key = row.getAttribute('data-key')
      if (key === null) continue
      changed = rows.measure(key, row.getBoundingClientRect().height) || changed
      if (seen && !seen.rows.has(row)) {
        seen.rows.add(row)
        seen.observer.observe(row)
      }
    }
    if (seen) {
      for (const row of seen.rows) {
        if (row.isConnected) continue
        seen.rows.delete(row)
        seen.observer.unobserve(row)
      }
    }
    if (changed) measured()
    else settle()
  })

  useEffect(() => {
    const view = box()
    if (!view) return
    const observer = new ResizeObserver(() => {
      if (width.current !== 0 && width.current !== view.clientWidth) rows.forget()
      width.current = view.clientWidth
      measured()
    })
    watch.current = { observer, rows: new Set() }
    observer.observe(view)
    let timer: ReturnType<typeof setTimeout> | undefined
    const rested = () => {
      clearTimeout(timer)
      scrolling.current = false
      if (shift.current !== 0) measured()
    }
    const scrolled = () => {
      scrolling.current = true
      hold()
      show()
      clearTimeout(timer)
      // Not every browser says when a scroll has ended.
      timer = setTimeout(rested, RESTS)
      if (!scrolling.current) measured()
    }
    view.addEventListener('scroll', scrolled, { passive: true })
    view.addEventListener('scrollend', rested)
    return () => {
      observer.disconnect()
      watch.current = null
      clearTimeout(timer)
      view.removeEventListener('scroll', scrolled)
      view.removeEventListener('scrollend', rested)
    }
  }, [box, rows, hold, show])

  useLayoutEffect(() => {
    if (wanted.current === null) return
    const row = [...(list.current?.children ?? [])].find(
      (one) => one.getAttribute('data-key') === wanted.current,
    )
    if (!(row instanceof HTMLElement)) return
    wanted.current = null
    const inside = row.hasAttribute('tabindex') ? row : row.querySelector<HTMLElement>(FOCUSABLE)
    inside?.focus({ preventScroll: true })
  })

  // The row that had the focus is gone, and with it the place of the keyboard.
  const lost = held !== null && rows.indexOf(held) < 0
  useLayoutEffect(() => {
    if (!lost) return
    setHeld(null)
    if (document.activeElement === document.body) box()?.focus({ preventScroll: true })
  }, [lost, box])

  // The browser would scroll to where it takes the end to be, before the rows there are known.
  const keys = (event: KeyboardEvent) => {
    if (event.target !== box() || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.key !== 'End' && event.key !== 'Home') return
    event.preventDefault()
    if (event.key === 'End' && follow) toEnd()
    else if (event.key === 'End') scrollTo(items.length - 1, 'end')
    else scrollTo(0)
  }

  const focused = held === null ? -1 : rows.indexOf(held)
  const between = (from: number, to: number) =>
    items
      .slice(Math.max(0, from), Math.max(0, to))
      .map((item, i) => ({ item, index: Math.max(0, from) + i }))
  // The row with the focus stays, with a row on both sides, so that Tab has somewhere to go.
  const [from, to] = range
  const places = [
    ...(focused >= 0 ? between(focused - 1, Math.min(focused + 2, from)) : []),
    ...between(from, to),
    ...(focused >= 0 ? between(Math.max(focused - 1, to), focused + 2) : []),
  ]

  const stay = () => {
    release()
    hold(true)
  }

  return {
    rows,
    places,
    list,
    /** For an element below the one that holds the rows. */
    below,
    box,
    following,
    away,
    toEnd,
    scrollTo,
    /** Whether the last row is ready, because it is in view or close to it. */
    nearEnd: () => {
      const view = box()
      if (!view) return false
      const end = view.scrollTop - shift.current + (view.clientHeight || UNKNOWN)
      return rows.at(end + AROUND) >= rows.count - 1
    },
    /** The first row that is in view. */
    first: () => rows.at((box()?.scrollTop ?? 0) - shift.current),
    /** Brings a row into view, unless all of it is. Someone reads it now, so following stops. */
    reveal: (index: number) => {
      const view = box()
      const top = rows.offset(index) + shift.current - (view?.scrollTop ?? 0)
      const inView = view !== null && top >= 0 && top + rows.height(index) <= view.clientHeight
      if (inView) stay()
      else scrollTo(index, 'center')
    },
    /** Stops following, and keeps what is at the top there when a row below it grows. */
    stay,
    /** Moves the focus to a row, or to the first thing in it that takes the focus. */
    focus: (index: number) => {
      const key = rows.keys[index]
      if (key === undefined) return
      wanted.current = key
      setHeld(key)
      scrollTo(index, 'nearest')
      measured()
    },
    shift: shift.current,
    topOf: (index: number) => rows.offset(index) + shift.current,
    /** For the `ScrollArea`. */
    onKeyDown: keys,
    /** For the element that holds the rows. */
    onFocus: (event: FocusEvent) => {
      const row = event.target.closest('[data-key]')
      setHeld(row?.getAttribute('data-key') ?? null)
    },
    onBlur: (event: FocusEvent) => {
      if (!event.currentTarget.contains(event.relatedTarget)) setHeld(null)
    },
  }
}
