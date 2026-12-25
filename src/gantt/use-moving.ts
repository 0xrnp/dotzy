import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react'
import { forget, type Moving, wake } from '../engine/loop'
import type { Dates, GanttTask, Work } from './tasks'
import { readTime, shiftTime } from './time'
import { datesOf } from './use-changes'

/** Which part of a bar is held: all of it, or one of its ends. */
export type Part = 'all' | 'start' | 'end'

/** A task that somebody is moving, and by how many days each of its ends. */
export interface Held {
  key: string
  by: 'pointer' | 'keys'
  start: number
  end: number
}

interface Options<Task extends GanttTask> {
  editable: boolean
  /** The tasks as they are without the one that is held. */
  workOf: (key: string) => Work<Task> | undefined
  /** False while it is being saved. */
  free: (key: string) => boolean
  /** The day under a place on the screen. */
  dayAt: (x: number) => number
  view: () => HTMLElement | null
  /** Where the part of the view begins and ends that shows time, on the screen. */
  edges: () => readonly [left: number, right: number]
  onEnd: (work: Work<Task>, dates: Dates | null) => void
  onChange: (kind: 'lifted' | 'moved', key: string, dates: Dates) => void
}

/** Moving less than this is a click. */
const CLICK = 4
/** A finger has to rest this long on a task, in milliseconds. Before that it scrolls. */
const HOLD = 350
/** Near an edge the chart scrolls by itself, up to so many pixels a second. */
const EDGE = 36
const SPEED = 700

export const movedDates = (task: GanttTask, { start, end }: Pick<Held, 'start' | 'end'>): Dates => {
  const now = datesOf(task)
  return { start: shiftTime(now.start, start), end: shiftTime(now.end, end) }
}

/** Holds one task, with a pointer or with keys, until it is put down. */
export function useMoving<Task extends GanttTask>(options: Options<Task>) {
  const [held, setHeld] = useState<Held | null>(null)
  /** What is true now. The state follows with the next render. */
  const now = useRef<Held | null>(null)
  const latest = useRef(options)
  latest.current = options
  const letGo = useRef<(() => void) | null>(null)

  const change = (next: Held | null) => {
    now.current = next
    setHeld(next)
  }

  const lift = (key: string, by: Held['by']) => {
    const { workOf, editable, free, onChange } = latest.current
    const work = workOf(key)
    if (!work?.timed || !editable || !free(key)) return false
    const already = now.current?.key === key ? now.current : null
    change({ key, by, start: already?.start ?? 0, end: already?.end ?? 0 })
    if (!already) onChange('lifted', key, datesOf(work.task))
    return true
  }

  /** Moves an end, or both, to so many days from where they were. */
  const put = (part: Part, days: number, from: Pick<Held, 'start' | 'end'>) => {
    const old = now.current
    const work = old && latest.current.workOf(old.key)
    if (!old || !work) return
    // One day has to be left of it.
    const spare = work.milestone ? 0 : Math.max(0, Math.ceil(work.to - work.from) - 1)
    let { start, end } = from
    if (part === 'all' || work.milestone) {
      start += days
      end += days
    } else if (part === 'start') start = Math.min(start + days, end + spare)
    else end = Math.max(end + days, start - spare)
    if (start === old.start && end === old.end) return
    const dates = movedDates(work.task, { start, end })
    // Beyond what the chart can show.
    if (!readTime(dates.start, true) || (!work.milestone && !readTime(dates.end, true))) return
    change({ ...old, start, end })
    latest.current.onChange('moved', old.key, dates)
  }

  const end = (keep: boolean) => {
    letGo.current?.()
    letGo.current = null
    const last = now.current
    if (!last) return
    change(null)
    const work = latest.current.workOf(last.key)
    if (!work) return
    const moved = keep && (last.start !== 0 || last.end !== 0)
    latest.current.onEnd(work, moved ? movedDates(work.task, last) : null)
  }

  useEffect(
    () => () => {
      letGo.current?.()
      letGo.current = null
      now.current = null
    },
    [],
  )

  const press = (event: ReactPointerEvent, key: string, part: Part) => {
    if (event.button !== 0 || !event.isPrimary || !options.editable || letGo.current) return
    if (now.current && now.current.key !== key) end(true)
    if (!options.free(key)) return
    const { pointerId, clientX, clientY, pointerType } = event
    const held = now.current?.key === key
    const finger = pointerType !== 'mouse'
    const origin = options.dayAt(clientX)
    const from = { start: now.current?.start ?? 0, end: now.current?.end ?? 0 }
    let x = clientX
    let dragging = false
    let ready = !finger || held

    const follow = () => {
      put(part, Math.round(latest.current.dayAt(x) - origin), from)
    }
    const scroller: Moving = {
      step: (dt) => {
        const view = latest.current.view()
        if (!dragging || !view) return false
        const [left, right] = latest.current.edges()
        const near = x < left + EDGE ? x - left - EDGE : x > right - EDGE ? x - right + EDGE : 0
        if (near === 0) return false
        view.scrollLeft += Math.max(-1, Math.min(1, near / EDGE)) * SPEED * dt
        follow()
        return true
      },
    }
    const timer = finger && !held ? setTimeout(() => begin('keys'), HOLD) : undefined
    const begin = (by: Held['by']) => {
      ready = true
      if (!lift(key, by)) stop()
    }
    const moved = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      // It was let go where the page is not told, such as over a menu of the system.
      if (move.buttons === 0) {
        up(move)
        return
      }
      const far = Math.hypot(move.clientX - clientX, move.clientY - clientY)
      x = move.clientX
      if (!ready) {
        if (far > 2 * CLICK) stop()
        return
      }
      if (!dragging) {
        if (far < CLICK) return
        dragging = true
        if (!lift(key, 'pointer')) {
          stop()
          return
        }
        document.getSelection()?.removeAllRanges()
      }
      follow()
      wake(scroller)
    }
    const up = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      if (!dragging) {
        // A finger that rested has picked it up, which its click would undo.
        if (finger && ready && !held) noClick()
        stop()
        return
      }
      noClick()
      end(true)
    }
    const cancelled = (move: PointerEvent) => {
      if (move.pointerId !== pointerId) return
      if (dragging) end(false)
      else stop()
    }
    const keys = (down: KeyboardEvent) => {
      if (!dragging || down.key !== 'Escape') return
      // Not also for the dialog that the chart may be in.
      down.preventDefault()
      down.stopPropagation()
      addEventListener('pointerup', noClick, { once: true })
      end(false)
    }
    // The browser would scroll now that the task is held.
    const hold = (touch: TouchEvent) => {
      if (ready && touch.cancelable) touch.preventDefault()
    }
    const stop = () => {
      clearTimeout(timer)
      forget(scroller)
      removeEventListener('pointermove', moved)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', cancelled)
      removeEventListener('keydown', keys, true)
      removeEventListener('touchmove', hold)
      letGo.current = null
    }
    addEventListener('pointermove', moved)
    addEventListener('pointerup', up)
    addEventListener('pointercancel', cancelled)
    addEventListener('keydown', keys, true)
    addEventListener('touchmove', hold, { passive: false })
    letGo.current = stop
  }

  return {
    held,
    press,
    lift: (key: string) => {
      if (now.current && now.current.key !== key) end(true)
      return lift(key, 'keys')
    },
    end,
    /** One step with keys or a button. */
    step: (part: Part, days: number) => {
      if (now.current) put(part, days, now.current)
    },
  }
}

/** The click that a browser sends after a drag is not one of the person. */
function noClick() {
  const stop = (click: MouseEvent) => {
    click.stopPropagation()
    click.preventDefault()
  }
  addEventListener('click', stop, { capture: true, once: true })
  setTimeout(() => removeEventListener('click', stop, { capture: true }), 50)
}
