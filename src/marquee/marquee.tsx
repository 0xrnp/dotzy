import {
  Children,
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type FocusEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Turn } from '../dot-morph/turn'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import './marquee.css'

export interface MarqueeProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  /** Names the row for screen readers, such as "Works with". */
  label: string
  /** Each one is an item. They are drawn more than once, so give them no ids. */
  children?: ReactNode
  /** A column needs a height: 240 pixels, unless you give it one. */
  orientation?: 'horizontal' | 'vertical' | undefined
  /** Pixels in a second. With 0 it stands still, and can be scrolled. */
  speed?: number | undefined
  /** Runs the other way. */
  reverse?: boolean | undefined
  /** Pixels between two items. */
  gap?: number | undefined
  /** What the button does while it runs. */
  pauseLabel?: string | undefined
  /** What the button does while it stands. */
  playLabel?: string | undefined
}

/** Enough for a wide screen. More would only be copies of something with hardly any width. */
const MOST_COPIES = 60
/** How far the dots at both ends reach, as drawn in `marquee.css`. */
const FADE = { horizontal: 48, vertical: 24 }

const sensible = (value: number, instead: number) =>
  Number.isFinite(value) ? Math.max(0, value) : instead

interface Size {
  /** From an item to its first copy, in pixels. */
  length: number
  copies: number
}

/**
 * Runs past without an end. It stops under the pointer, for the keyboard and by its button, and then
 * it is a row that can be scrolled. With `calm` motion or none it is always that.
 */
export function Marquee({
  label,
  children,
  orientation = 'horizontal',
  speed = 40,
  reverse = false,
  gap = 40,
  pauseLabel = 'Pause',
  playLabel = 'Play',
  className,
  style,
  ...rest
}: MarqueeProps) {
  const { motion } = useDotzy()
  const live = useLive()
  const view = useRef<HTMLElement>(null)
  const track = useRef<HTMLDivElement>(null)
  const first = useRef<HTMLUListElement>(null)
  const [size, setSize] = useState<Size>()
  const [paused, setPaused] = useState(false)
  /** The keyboard is on something in it. */
  const [held, setHeld] = useState(false)
  /** A copy can be pressed, but the keyboard never goes there. */
  const [pointed, setPointed] = useState(false)
  const [scrolls, setScrolls] = useState(false)
  /** How far it has run, in pixels. Kept while it changes from running to scrolling and back. */
  const at = useRef(0)

  const items = Children.toArray(children)
  const vertical = orientation === 'vertical'
  const pace = sensible(speed, 40)
  const mayRun = live && motion === 'lively' && pace > 0 && items.length > 0
  const { length, copies } = mayRun && size ? size : { length: 0, copies: 0 }
  const moves = length > 0
  const running = moves && !paused && !held

  /** Dots stand only where there is more. While it runs there always is, at both ends. */
  const mark = useCallback(() => {
    const box = view.current
    if (!box) return
    const over = vertical ? box.scrollHeight - box.clientHeight : box.scrollWidth - box.clientWidth
    const rtl = !vertical && getComputedStyle(box).direction === 'rtl'
    const before = vertical ? box.scrollTop : box.scrollLeft + (rtl ? over : 0)
    const most = vertical ? FADE.vertical : FADE.horizontal
    const dots = (beyond: number) => `${running ? most : Math.min(most, Math.max(0, beyond))}px`
    box.style.setProperty('--dz-marquee-before', dots(before))
    box.style.setProperty('--dz-marquee-after', dots(over - before))
    setScrolls(over > 1)
  }, [vertical, running])

  useEffect(() => {
    const box = view.current
    const set = first.current
    if (!box || !set) return
    const measure = () => {
      // Not rounded, or the copies would jump by a part of a pixel.
      const long = Number.parseFloat(getComputedStyle(set)[vertical ? 'height' : 'width']) || 0
      const room = vertical ? box.clientHeight : box.clientWidth
      const next = long > 0 && room > 0 ? Math.min(MOST_COPIES, Math.ceil(room / long)) : 0
      const found = { length: next > 0 ? long : 0, copies: next }
      setSize((old) => (old?.length === found.length && old.copies === next ? old : found))
      mark()
    }
    const sizes = new ResizeObserver(measure)
    sizes.observe(box)
    sizes.observe(set)
    const sight = new IntersectionObserver((entries) => {
      box.toggleAttribute('data-away', !(entries.at(-1)?.isIntersecting ?? true))
    })
    sight.observe(box)
    measure()
    return () => {
      sizes.disconnect()
      sight.disconnect()
    }
  }, [vertical, mark])

  /** The row looks the same before and after, whether it was moved or scrolled there. */
  useLayoutEffect(() => {
    const box = view.current
    if (!box || !moves) return
    const animation = running ? track.current?.getAnimations?.()[0] : undefined
    if (!running) {
      const way = !vertical && getComputedStyle(box).direction === 'rtl' ? -1 : 1
      box.scrollTo({ [vertical ? 'top' : 'left']: at.current * way, behavior: 'instant' })
      const chosen = document.activeElement
      if (chosen && chosen !== box && box.contains(chosen))
        chosen.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
      return
    }
    box.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    if (!animation) return
    const time = (length / pace) * 1000
    const share = (at.current % length) / length
    animation.currentTime = (reverse ? 1 - share : share) * time
    return () => {
      const now = animation.currentTime
      if (typeof now !== 'number') return
      const done = (now % time) / time
      at.current = (reverse ? 1 - done : done) * length
    }
  }, [moves, running, length, pace, reverse, vertical])

  useLayoutEffect(mark, [mark])

  // A press on the keyboard comes before the focus moves, and by then the copies have to be closed.
  useEffect(() => {
    if (!pointed) return
    const close = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      for (const copy of track.current?.querySelectorAll('[data-copy]') ?? [])
        copy.toggleAttribute('inert', true)
      setPointed(false)
    }
    document.addEventListener('keydown', close, true)
    return () => document.removeEventListener('keydown', close, true)
  }, [pointed])

  /** Has to be read before the animation is taken away. */
  const keep = () => {
    const box = view.current
    if (!box || !moves) return
    if (running) {
      const done = track.current?.getAnimations?.()[0]?.effect?.getComputedTiming().progress
      if (typeof done === 'number') at.current = done * length
    } else at.current = Math.abs(vertical ? box.scrollTop : box.scrollLeft) % length
  }

  return (
    <div
      {...rest}
      className={className ? `dz-marquee ${className}` : 'dz-marquee'}
      data-orientation={orientation}
      data-running={running || undefined}
      style={
        {
          '--dz-marquee-gap': `${sensible(gap, 40)}px`,
          '--dz-marquee-length': `${length}px`,
          '--dz-marquee-time': `${moves ? length / pace : 0}s`,
          ...style,
        } as CSSProperties
      }
    >
      <section
        ref={view}
        aria-label={label}
        className="dz-marquee-view"
        tabIndex={!running && scrolls ? 0 : undefined}
        onScroll={() => {
          if (!running) mark()
        }}
        onPointerEnter={() => setPointed(true)}
        onFocus={(event: FocusEvent<HTMLElement>) => {
          if (!event.target.matches(':focus-visible')) return
          if (!held) keep()
          setHeld(true)
        }}
        onBlur={(event) => {
          if (!held || event.currentTarget.contains(event.relatedTarget)) return
          keep()
          setHeld(false)
        }}
      >
        <div ref={track} className="dz-marquee-track" data-reverse={reverse || undefined}>
          <ul ref={first} className="dz-marquee-set">
            {items.map((item, i) => (
              <li key={keyOf(item, i)}>{item}</li>
            ))}
          </ul>
          {[...Array(copies).keys()].map((n) => (
            <div
              key={n}
              className="dz-marquee-set"
              data-copy=""
              aria-hidden="true"
              inert={!pointed}
              // The press works, and the focus stays out of what is hidden from a screen reader.
              onMouseDown={(event) => event.preventDefault()}
            >
              {items.map((item, i) => (
                <div key={keyOf(item, i)}>{item}</div>
              ))}
            </div>
          ))}
        </div>
      </section>
      {moves ? (
        <Turn
          paused={paused}
          label={paused ? playLabel : pauseLabel}
          onPress={() => {
            keep()
            setPaused(!paused)
          }}
        />
      ) : null}
    </div>
  )
}

const keyOf = (item: ReactNode, i: number) =>
  typeof item === 'object' && item !== null && 'key' in item && item.key ? item.key : i
