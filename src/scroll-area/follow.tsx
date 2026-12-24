import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import './follow.css'

/** Where a box should be scrolled to, or null to leave it alone. */
export type Aim = (box: HTMLElement) => number | null

interface FollowOptions {
  /** False never scrolls. */
  enabled?: boolean | undefined
  /** Without one, the end is kept in view. */
  aim?: Aim | undefined
}

/** Less than this from the end counts as the end, because scroll positions are rounded. */
const SLACK = 1
const NEAR_END = 12

const endOf = (box: HTMLElement) => box.scrollHeight - box.clientHeight

/**
 * Keeps the newest content of a `ScrollArea` in view until the reader scrolls away. Put `content`
 * on an element inside the area that grows with it.
 */
export function useFollow<Content extends HTMLElement>({
  enabled = true,
  aim,
}: FollowOptions = {}) {
  const content = useRef<Content>(null)
  const { motion } = useDotwork()
  const [following, setFollowing] = useState(enabled)
  const [scrolls, setScrolls] = useState(false)
  // `heading` is where our own smooth scroll is going, so its events are not taken for the reader's.
  const held = useRef({ following: enabled, top: 0, heading: null as number | null })
  const latest = useRef({ aim, motion })
  latest.current = { aim, motion }

  const box = useCallback(
    () => content.current?.closest<HTMLElement>('.dw-scroll-viewport') ?? null,
    [],
  )

  const set = useCallback((next: boolean) => {
    held.current.following = next
    if (!next) held.current.heading = null
    setFollowing(next)
  }, [])

  const settle = useCallback(() => {
    const view = box()
    if (!view) return
    const now = held.current
    if (now.following) {
      const wanted = latest.current.aim ? latest.current.aim(view) : endOf(view)
      const top = wanted === null ? view.scrollTop : Math.min(endOf(view), Math.max(0, wanted))
      if (Math.abs(top - view.scrollTop) > SLACK) {
        if (latest.current.aim && latest.current.motion !== 'off') {
          now.heading = top
          view.scrollTo({ top, behavior: 'smooth' })
        } else {
          view.scrollTop = top
        }
      }
    }
    // The browser may have moved it as well, to make up for a change above.
    now.top = view.scrollTop
    setScrolls(endOf(view) > SLACK)
  }, [box])

  useEffect(() => {
    set(enabled)
  }, [enabled, set])

  useEffect(() => {
    const view = box()
    if (!view || !enabled) return

    const scrolled = () => {
      const { top: before, heading } = held.current
      const top = view.scrollTop
      held.current.top = top
      if (heading !== null) {
        if (Math.abs(top - heading) <= SLACK) held.current.heading = null
        return
      }
      const left = endOf(view) - top
      if (top > before && left <= NEAR_END) set(true)
      else if (left > SLACK && (top < before || (latest.current.aim && top !== before))) set(false)
    }
    // Sooner than the scroll event, so growing text cannot pull the reader back down.
    const wheeled = (event: WheelEvent) => {
      if (event.deltaY < 0 && view.scrollTop > 0) set(false)
      else if (latest.current.aim && event.deltaY > 0) held.current.heading = null
    }
    const took = () => {
      held.current.heading = null
    }

    // The observer runs after layout and before paint, so new content never shows out of place.
    const observer = new ResizeObserver(settle)
    observer.observe(view)
    if (content.current) observer.observe(content.current)
    view.addEventListener('scroll', scrolled, { passive: true })
    view.addEventListener('wheel', wheeled, { passive: true })
    view.addEventListener('touchmove', took, { passive: true })
    view.addEventListener('keydown', took)
    view.addEventListener('scrollend', took)
    return () => {
      observer.disconnect()
      view.removeEventListener('scroll', scrolled)
      view.removeEventListener('wheel', wheeled)
      view.removeEventListener('touchmove', took)
      view.removeEventListener('keydown', took)
      view.removeEventListener('scrollend', took)
    }
  }, [box, enabled, set, settle])

  return {
    content,
    box,
    following,
    /** The reader has left, and there is something to go back to. */
    away: enabled && !following && scrolls,
    settle,
    release: useCallback(() => set(false), [set]),
    follow: useCallback(() => {
      set(true)
      settle()
    }, [set, settle]),
  }
}

/** For buttons that go once they are used: the `ScrollArea` they were in takes the focus over. */
export function Passing(props: ComponentPropsWithoutRef<'div'>) {
  const box = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const element = box.current
    // React cleans up before it takes the element off the page, so the focus is still in it.
    return () => {
      if (!element?.contains(document.activeElement)) return
      element.closest<HTMLElement>('.dw-scroll-viewport')?.focus({ preventScroll: true })
    }
  }, [])
  return <div {...props} ref={box} />
}

export interface JumpButtonProps {
  shown: boolean
  children: ReactNode
  onClick: () => void
}

/** Floats over the bottom of its positioned parent. */
export function JumpButton({ shown, children, onClick }: JumpButtonProps) {
  if (!shown) return null
  return (
    <button type="button" className="dw-jump" onClick={onClick}>
      {children}
      <Icon name="arrow-down" />
    </button>
  )
}
