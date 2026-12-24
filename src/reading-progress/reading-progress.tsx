import { Progress } from '@base-ui/react/progress'
import { type ComponentPropsWithoutRef, type RefObject, useEffect, useRef, useState } from 'react'
import { Board } from '../engine/board'
import { type Tone, Wire } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
import './reading-progress.css'

export interface ReadingProgressProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** What is read: an article, or a box that scrolls by itself. The whole page when left out. */
  target?: RefObject<HTMLElement | null> | undefined
  /** Stands where you put it, instead of along the top of the window. */
  inline?: boolean | undefined
  /** Its own colour: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  label?: string | undefined
}

// Its light is as high as the strip, so nothing cuts it off.
const WIRE = { taper: false, swell: 0.4, glow: 5 } as const
/** Scrolling has come to rest after this long without an event. */
const REST = 200

/** With nothing left below it is read, also when there was nothing to scroll. */
const share = (passed: number, whole: number) =>
  passed >= whole - 1 ? 1 : passed > 0 ? passed / whole : 0

/** The box that moves it: itself or one around it. `null` is the window. */
function scrollerOf(target: Element): Element | null {
  for (let box: Element | null = target; box && box !== document.body; box = box.parentElement) {
    if (box.scrollHeight <= box.clientHeight) continue
    if (/auto|scroll/.test(getComputedStyle(box).overflowY)) return box
  }
  return null
}

function readShare(target: ReadingProgressProps['target']): number {
  if (!target) return share(scrollY, document.documentElement.scrollHeight - innerHeight)
  const text = target.current
  if (!text) return 0
  const scroller = scrollerOf(text)
  if (scroller === text) return share(text.scrollTop, text.scrollHeight - text.clientHeight)
  const { top, height } = text.getBoundingClientRect()
  const view = scroller?.getBoundingClientRect() ?? { top: 0, height: innerHeight }
  return share(view.top - top, height - view.height)
}

/** The wire is moved past React, which hears of it only when scrolling rests. */
export function ReadingProgress({
  className,
  target,
  inline = false,
  color,
  label = 'Reading progress',
  ...rest
}: ReadingProgressProps) {
  const live = useLive()
  const locale = useLocale()
  const { motion, revision } = useDotwork()
  const canvas = useRef<HTMLCanvasElement>(null)
  const held = useRef<{ wire: Wire; board: Board } | null>(null)
  const [read, setRead] = useState<number | null>(null)
  const latest = useRef({ motion, color })
  latest.current = { motion, color }

  useEffect(() => {
    if (!canvas.current) return
    const wire = new Wire(WIRE)
    wire.color = latest.current.color
    const show = () => {
      const now = readShare(target)
      wire.show(now === 1 ? 'done' : 'busy', now)
      return Math.round(now * 100)
    }
    setRead(show())
    wire.jump()
    const board = new Board(canvas.current, { wires: [wire], motion: latest.current.motion })
    held.current = { wire, board }

    let timer: ReturnType<typeof setTimeout>
    // Pictures and fonts that arrive late make the text longer, and the text itself may be late.
    const observer = new ResizeObserver(() => follow())
    let watched: Element | null = null
    const watch = () => {
      const text = target?.current
      if (!text || text === watched) return
      watched = text
      observer.observe(text)
      if (text.firstElementChild) observer.observe(text.firstElementChild)
    }
    const follow = () => {
      watch()
      const now = show()
      board.wake()
      clearTimeout(timer)
      timer = setTimeout(() => setRead(now), REST)
    }
    // Captured, because a box that scrolls by itself does not tell the window.
    addEventListener('scroll', follow, { capture: true, passive: true })
    addEventListener('resize', follow)
    watch()
    observer.observe(document.body)
    return () => {
      clearTimeout(timer)
      removeEventListener('scroll', follow, { capture: true })
      removeEventListener('resize', follow)
      observer.disconnect()
      board.destroy()
      held.current = null
    }
  }, [target])

  useEffect(() => {
    held.current?.board.update({ motion })
  }, [motion])

  useEffect(() => {
    held.current?.board.refresh(revision)
  }, [revision])

  useEffect(() => {
    if (!held.current) return
    held.current.wire.color = color
    held.current.board.wake()
  }, [color])

  return (
    <Progress.Root
      aria-label={label}
      {...rest}
      // Without scripts it knows nothing, and shows nothing.
      aria-hidden={live ? undefined : true}
      className={className ? `dw-reading ${className}` : 'dw-reading'}
      data-inline={inline || undefined}
      data-live={live || undefined}
      value={read}
      locale={locale}
    >
      <span className="dw-reading-wire" aria-hidden="true">
        <canvas ref={canvas} />
      </span>
    </Progress.Root>
  )
}
