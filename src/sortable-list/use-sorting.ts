import {
  type FocusEvent,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { type Place, samePlace } from './arrange'
import { Sorter } from './sorter'

export interface SortList {
  key: string
  /** Names of its rows, in order. */
  rows: readonly string[]
}

export interface Held {
  key: string
  to: Place
  by: 'pointer' | 'keys'
}

export interface SortMove {
  key: string
  from: Place
  to: Place
}

/** What has just happened, to be put into words. */
export interface SortNews {
  kind: 'lifted' | 'moved' | 'dropped' | 'returned'
  key: string
  place: Place
  /** Rows of that list, with this one. */
  count: number
}

interface SortingOptions {
  lists: readonly SortList[]
  disabled: boolean
  /** Rows can be taken anywhere with a mouse, and moved to other lists. */
  free?: boolean | undefined
  /** False for a list that takes no more. */
  allows?: ((list: string, key: string) => boolean) | undefined
  /** Rows that must stay where they are for now. */
  locked?: ((key: string) => boolean) | undefined
  onDrop: (move: SortMove) => void
  say: (news: SortNews) => string
}

/** A page that stores the new order somewhere first may take this long, in milliseconds. */
const STORED_IN = 1000
/** Moving less than this is a click. */
const CLICK = 4
const CONTROLS =
  'a, button, input, select, textarea, label, summary, [contenteditable], [role="slider"]'

const findPlace = (lists: readonly SortList[], key: string): Place | null => {
  for (const { key: list, rows } of lists) {
    const index = rows.indexOf(key)
    if (index >= 0) return { list, index }
  }
  return null
}

/** Holds one row of one or more lists, with a pointer or with keys, until it is put down. */
export function useSorting(options: SortingOptions) {
  const { lists, disabled, free = false } = options
  const root = useRef<HTMLDivElement>(null)
  const slot = useRef<HTMLDivElement>(null)
  const [sorter] = useState(() => new Sorter())
  const [held, setHeld] = useState<Held | null>(null)
  const [news, setNews] = useState('')
  const latest = useRef(options)
  latest.current = options
  /** What is true now. The state follows with the next render. */
  const now = useRef<Held | null>(null)
  const ended = useRef<{
    key: string
    from: Place | null
    moved: boolean
    /** The page has not taken the new order yet. */
    waits: boolean
  } | null>(null)
  /** A row that had the focus. In another list it is a new element, which has to get it again. */
  const focused = useRef<string | null>(null)
  const letGo = useRef<(() => void) | null>(null)

  const change = (next: Held | null) => {
    now.current = next
    setHeld(next)
  }
  const tell = (kind: SortNews['kind'], key: string, place: Place) => {
    const rows = latest.current.lists.find((list) => list.key === place.list)?.rows ?? []
    const count = rows.includes(key) ? rows.length : rows.length + 1
    setNews(latest.current.say({ kind, key, place, count }))
  }
  const allows = (list: string) => {
    const key = now.current?.key
    if (key === undefined) return false
    const home = findPlace(latest.current.lists, key)?.list
    return list === home || (latest.current.allows?.(list, key) ?? true)
  }

  /** Rows of a list without the held one, so also its last place. */
  const room = (list: string, key: string) =>
    latest.current.lists.find((one) => one.key === list)?.rows.filter((row) => row !== key)
      .length ?? 0

  const handleOf = (key: string) => {
    const rows = root.current?.querySelectorAll<HTMLElement>('[data-sort-row]') ?? []
    const row = [...rows].find((one) => one.dataset.sortRow === key)
    return row?.querySelector<HTMLElement>('[data-sort-handle]')
  }

  /** Call it right before a row goes to another list. */
  const keepFocus = (key: string) => {
    if (handleOf(key)?.closest('[data-sort-row]')?.contains(document.activeElement)) {
      focused.current = key
    }
  }

  const lift = (key: string, by: Held['by']) => {
    const place = findPlace(latest.current.lists, key)
    if (!place || latest.current.disabled || latest.current.locked?.(key)) return
    const already = now.current?.key === key
    ended.current = null
    change({ key, to: already && now.current ? now.current.to : place, by })
    if (!already) tell('lifted', key, place)
  }
  const aim = (to: Place | null) => {
    if (!now.current || !to || samePlace(now.current.to, to)) return
    change({ ...now.current, to })
    tell('moved', now.current.key, to)
  }
  const end = (keep: boolean) => {
    letGo.current?.()
    letGo.current = null
    if (!now.current) return
    const { key, to: wanted } = now.current
    const from = findPlace(latest.current.lists, key)
    // Rows may have gone while this one was held.
    const to = { ...wanted, index: Math.min(wanted.index, room(wanted.list, key)) }
    const moved = keep && from !== null && !samePlace(from, to)
    sorter.letGo()
    keepFocus(key)
    ended.current = { key, from, moved, waits: false }
    change(null)
    if (moved) latest.current.onDrop({ key, from, to })
  }
  const latestEnd = useRef(end)
  latestEnd.current = end

  useEffect(() => {
    if (!root.current || !slot.current) return
    const detach = sorter.attach(root.current, slot.current)
    return () => {
      letGo.current?.()
      letGo.current = null
      ended.current = null
      detach()
    }
  }, [sorter])

  // After every render, because rows may come, go or change their height while one is held.
  useLayoutEffect(() => {
    if (held) {
      if (disabled || !findPlace(lists, held.key)) latestEnd.current(false)
      else sorter.hold(held.key, held.to)
      return
    }
    sorter.rest()
    if (focused.current !== null) {
      if (document.activeElement === document.body) {
        handleOf(focused.current)?.focus({ preventScroll: true })
      }
      sorter.show(focused.current)
      focused.current = null
    }
    const last = ended.current
    if (!last) return
    // The page has the last word on whether it moved, and may take a moment for it.
    const settle = (waits: boolean) => {
      const place = findPlace(latest.current.lists, last.key)
      const back = place !== null && last.from !== null && samePlace(place, last.from)
      if (last.moved && back && waits) return false
      ended.current = null
      if (place) tell(last.moved && !back ? 'dropped' : 'returned', last.key, place)
      return true
    }
    if (settle(true) || last.waits) return
    last.waits = true
    setTimeout(() => {
      if (ended.current === last) settle(false)
    }, STORED_IN)
  })

  const press = (event: ReactPointerEvent, key: string) => {
    if (event.button !== 0 || !event.isPrimary || disabled || letGo.current) return
    if (options.locked?.(key)) return
    const target = event.target instanceof Element ? event.target : null
    const handle = target?.closest('[data-sort-handle]')
    if (!handle) {
      // A finger on a row scrolls the page, and a mouse on a link follows it.
      if (!free || event.pointerType !== 'mouse' || target?.closest(CONTROLS)) return
    }
    if (now.current && now.current.key !== key) end(true)
    const { pointerId, clientX: x, clientY: y } = event
    let dragging = false

    const follow = (at: { x: number; y: number }) => aim(sorter.follow(at, allows))
    const moved = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      // It was let go where the page is not told, such as over a menu of the system.
      if (move.buttons === 0) {
        if (dragging) end(true)
        else stop()
        return
      }
      const at = { x: move.clientX, y: move.clientY }
      if (!dragging) {
        if (Math.hypot(at.x - x, at.y - y) < CLICK) return
        dragging = true
        sorter.take(key, { x, y }, free)
        lift(key, 'pointer')
        if (now.current) sorter.hold(key, now.current.to)
        document.getSelection()?.removeAllRanges()
      }
      follow(at)
    }
    const scrolled = () => {
      const at = sorter.at()
      if (at) follow(at)
    }
    const up = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      if (dragging) noClick(false)
      if (dragging) end(true)
      else stop()
    }
    const cancelled = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      if (dragging) end(false)
      else stop()
    }
    const keys = (down: globalThis.KeyboardEvent) => {
      if (!dragging || down.key !== 'Escape') return
      // Not also for the dialog that the list may be in.
      down.preventDefault()
      down.stopPropagation()
      noClick(true)
      end(false)
    }
    const stop = () => {
      removeEventListener('pointermove', moved)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancelled)
      removeEventListener('keydown', keys, true)
      removeEventListener('scroll', scrolled, true)
      letGo.current = null
    }
    addEventListener('pointermove', moved)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancelled)
    addEventListener('keydown', keys, true)
    addEventListener('scroll', scrolled, true)
    sorter.onScrolled = scrolled
    letGo.current = stop
  }

  const steps = (down: number, across = 0) => {
    const { key, to } = now.current ?? {}
    if (key === undefined || !to) return
    if (across === 0) {
      aim({ ...to, index: Math.min(room(to.list, key), Math.max(0, to.index + down)) })
      return
    }
    const open = lists.filter((list) => list.key === to.list || allows(list.key))
    const next = open[open.findIndex((list) => list.key === to.list) + across]
    if (next) aim({ list: next.key, index: Math.min(room(next.key, key), to.index) })
  }

  const keys = (event: KeyboardEvent) => {
    if (!now.current || event.altKey || event.ctrlKey || event.metaKey) return
    const rtl = root.current !== null && getComputedStyle(root.current).direction === 'rtl'
    const onward = rtl ? -1 : 1
    if (event.key === 'Escape') {
      event.stopPropagation()
      end(false)
    } else if (event.key === 'ArrowUp') steps(-1)
    else if (event.key === 'ArrowDown') steps(1)
    else if (event.key === 'Home') steps(Number.NEGATIVE_INFINITY)
    else if (event.key === 'End') steps(Number.POSITIVE_INFINITY)
    else if (free && event.key === 'ArrowRight') steps(0, onward)
    else if (free && event.key === 'ArrowLeft') steps(0, -onward)
    else return
    event.preventDefault()
  }

  return {
    root,
    slot,
    held,
    /** For someone who cannot see the row move. */
    news,
    announce: (text: string) => {
      ended.current = null
      setNews(text)
    },
    keepFocus,
    /** For a row. */
    press,
    /** For the handle of a row, and the buttons beside it. */
    keys,
    toggle: (key: string) => {
      if (now.current?.key === key) end(true)
      else {
        if (now.current) end(true)
        lift(key, 'keys')
      }
    },
    steps,
    left: (event: FocusEvent, key: string) => {
      // Going to another window and back changes nothing.
      if (now.current?.by !== 'keys' || now.current.key !== key) return
      if (document.activeElement === event.currentTarget) return
      const row = event.currentTarget.closest('[data-sort-row]')
      if (!row?.contains(event.relatedTarget)) end(true)
    },
  }
}

/** The click that follows a drag was not meant as one. It comes right after the pointer is let go. */
function noClick(down: boolean): void {
  const stop = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  const free = () => removeEventListener('click', stop, true)
  addEventListener('click', stop, { capture: true, once: true })
  if (!down) {
    setTimeout(free)
    return
  }
  const events = ['pointerup', 'pointercancel', 'pointerdown'] as const
  const over = ({ type }: Event) => {
    for (const name of events) removeEventListener(name, over, true)
    // Another press means that the page was never told of the end of this one.
    if (type === 'pointerdown') free()
    else setTimeout(free)
  }
  for (const name of events) addEventListener(name, over, true)
}
