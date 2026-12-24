import { Button } from '@base-ui/react/button'
import { ScrollArea } from '@base-ui/react/scroll-area'
import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { Icon } from '../look/icon'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import './carousel.css'

export interface CarouselItem {
  id: string
  content: ReactNode
}

export interface CarouselProps
  extends Omit<ComponentPropsWithoutRef<'section'>, 'children' | 'className'> {
  className?: string | undefined
  /** Names the carousel. */
  label: string
  /** One fills the view. Set `--dw-carousel-item` to a width to show several. */
  items: readonly CarouselItem[]
  previousLabel?: string | undefined
  nextLabel?: string | undefined
  /** Puts the position in words. Both count from 1, and differ when several items are in view. */
  position?: ((first: number, last: number, total: number) => string) | undefined
  empty?: ReactNode
}

const WIRE = { taper: false, swell: 0.4, glow: 0 } as const
/** Scrolling has come to rest after this long without an event. */
const REST = 150
/** An item counts as in view when this much of it is. */
const IN_VIEW = 0.6

const inWords = (first: number, last: number, total: number) =>
  first === last ? `${first} of ${total}` : `${first} to ${last} of ${total}`

/** It moves only when it is told to. */
export function Carousel({
  className,
  label,
  items,
  previousLabel = 'Previous',
  nextLabel = 'Next',
  position = inWords,
  empty = 'Nothing to show',
  ...rest
}: CarouselProps) {
  const { motion } = useDotwork()
  const view = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const [shown, setShown] = useState({ first: 0, last: 0 })
  /** Where a scroll that is still going will end, so that quick presses add up. */
  const heading = useRef<number | null>(null)
  const count = items.length

  useEffect(() => {
    const box = view.current
    if (!box || count === 0) return
    const measure = () => {
      const edges = box.getBoundingClientRect()
      const inView = [...(list.current?.children ?? [])].flatMap((item, i) => {
        const { left, right, width } = item.getBoundingClientRect()
        const seen = Math.min(right, edges.right) - Math.max(left, edges.left)
        return width > 0 && seen >= Math.min(width, edges.width) * IN_VIEW ? [i] : []
      })
      const [first] = inView
      const last = inView.at(-1)
      if (first === undefined || last === undefined) return
      setShown((old) => (old.first === first && old.last === last ? old : { first, last }))
    }
    let timer: ReturnType<typeof setTimeout>
    const scrolled = () => {
      measure()
      clearTimeout(timer)
      timer = setTimeout(() => {
        heading.current = null
      }, REST)
    }
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    box.addEventListener('scroll', scrolled, { passive: true })
    measure()
    return () => {
      clearTimeout(timer)
      observer.disconnect()
      box.removeEventListener('scroll', scrolled)
    }
  }, [count])

  const goTo = (index: number) => {
    const box = view.current
    const target = Math.min(count - 1, Math.max(0, index))
    const item = list.current?.children[target]
    if (!box || !item) return
    heading.current = target
    const edge = getComputedStyle(box).direction === 'rtl' ? 'right' : 'left'
    box.scrollBy({
      left: item.getBoundingClientRect()[edge] - box.getBoundingClientRect()[edge],
      behavior: motion === 'off' ? 'instant' : 'smooth',
    })
  }
  const move = (by: number) => goTo((heading.current ?? shown.first) + by)

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Keys pressed inside an item belong to it.
    if (event.target !== event.currentTarget) return
    const onward = getComputedStyle(event.currentTarget).direction === 'rtl' ? -1 : 1
    if (event.key === 'ArrowRight') move(onward)
    else if (event.key === 'ArrowLeft') move(-onward)
    else if (event.key === 'Home') goTo(0)
    else if (event.key === 'End') goTo(count - 1)
    else return
    event.preventDefault()
  }

  // A list that got shorter may not have been measured yet.
  const last = Math.min(shown.last, count - 1)
  const first = Math.min(shown.first, last)

  return (
    <section
      aria-roledescription="carousel"
      {...rest}
      aria-label={label}
      className={className ? `dw-carousel ${className}` : 'dw-carousel'}
    >
      {count === 0 ? (
        <p className="dw-carousel-empty">{empty}</p>
      ) : (
        <>
          <ScrollArea.Root>
            <ScrollArea.Viewport
              ref={view}
              className="dw-carousel-view"
              role="group"
              aria-label={label}
              onKeyDown={onKeyDown}
            >
              <ul ref={list} className="dw-carousel-items">
                {items.map(({ id, content }) => (
                  <li key={id}>{content}</li>
                ))}
              </ul>
            </ScrollArea.Viewport>
          </ScrollArea.Root>
          <div className="dw-carousel-bar">
            <Button
              className="dw-carousel-button"
              aria-label={previousLabel}
              disabled={first === 0}
              focusableWhenDisabled
              onClick={() => move(-1)}
            >
              <Icon name="arrow-left" />
            </Button>
            <Button
              className="dw-carousel-button"
              aria-label={nextLabel}
              disabled={last === count - 1}
              focusableWhenDisabled
              onClick={() => move(1)}
            >
              <Icon name="arrow-right" />
            </Button>
            <Wire className="dw-carousel-wire" value={(last + 1) / count} options={WIRE} />
            <span className="dw-carousel-position" aria-live="polite">
              {position(first + 1, last + 1, count)}
            </span>
          </div>
        </>
      )}
    </section>
  )
}
