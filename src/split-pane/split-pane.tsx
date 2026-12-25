import { Separator } from '@base-ui/react/separator'
import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Wire } from '../wire'
import './split-pane.css'

/** A share of the whole from 0 to 100, or a length that stays the same when the window changes. */
export type PaneLimit = number | `${number}px`

export interface SplitPaneProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** The first pane has the size. The second takes the rest. */
  children: readonly [ReactNode, ReactNode]
  /** `horizontal` puts the panes side by side. */
  direction?: 'horizontal' | 'vertical' | undefined
  /** Share of the first pane, from 0 to 100. */
  size?: number | undefined
  defaultSize?: number | undefined
  onSizeChange?: ((size: number) => void) | undefined
  /** The first pane is never smaller: a share from 0 to 100, or pixels such as `200px`. */
  min?: PaneLimit | undefined
  /** The first pane is never larger: a share from 0 to 100, or pixels such as `600px`. */
  max?: PaneLimit | undefined
  /** The first pane closes when it is made much smaller than `min`, or with Enter. */
  collapsible?: boolean | undefined
  /** Names the divider. */
  label?: string | undefined
}

/** Also in the stylesheet. */
const DIVIDER = 12
const STEP = 2
const BIG_STEP = 10
const WIRE = { taper: false, swell: 0.3, sag: 5, gap: 9, every: 60, glow: 0 } as const

const clamp = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n))

export function SplitPane({
  className,
  children: [first, second],
  direction = 'horizontal',
  size: controlled,
  defaultSize = 50,
  onSizeChange,
  min = 10,
  max = 90,
  collapsible = false,
  label = 'Resize',
  ...rest
}: SplitPaneProps) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const [kept, setKept] = useState(defaultSize)
  /** Room for both panes, in pixels. */
  const [room, setRoom] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [focused, setFocused] = useState(false)
  /** From the start of the divider to where it was taken hold of. */
  const grip = useRef(0)
  const wanted = controlled ?? kept
  const opened = useRef(wanted > 0 ? wanted : 50)
  const sideways = direction === 'horizontal'

  useLayoutEffect(() => {
    const box = root.current
    if (!box) return
    const measure = () =>
      setRoom(Math.max(0, (sideways ? box.clientWidth : box.clientHeight) - DIVIDER))
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    measure()
    return () => observer.disconnect()
  }, [sideways])

  const share = (limit: PaneLimit, unknown: number) =>
    typeof limit === 'number' ? limit : room > 0 ? (Number.parseFloat(limit) / room) * 100 : unknown
  const high = clamp(share(max, 100), 0, 100)
  const low = clamp(share(min, 0), 0, high)
  // What was asked for is kept, so a pane squeezed by a small window grows back with it.
  const size = collapsible && wanted <= 0 ? 0 : clamp(wanted, low, high)

  const change = (next: number) => {
    const settled = collapsible && next < low / 2 ? 0 : Math.round(clamp(next, low, high) * 10) / 10
    if (settled > 0) opened.current = settled
    if (settled === size) return
    setKept(settled)
    onSizeChange?.(settled)
  }

  const backwards = () =>
    sideways && root.current !== null && getComputedStyle(root.current).direction === 'rtl'

  /** Where the pointer is, in pixels from the start of the first pane. */
  const position = (event: PointerEvent) => {
    const box = root.current?.getBoundingClientRect()
    if (!box) return 0
    if (!sideways) return event.clientY - box.top
    return backwards() ? box.right - event.clientX : event.clientX - box.left
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.shiftKey ? BIG_STEP : STEP
    const [less, more] = sideways
      ? backwards()
        ? ['ArrowRight', 'ArrowLeft']
        : ['ArrowLeft', 'ArrowRight']
      : ['ArrowUp', 'ArrowDown']
    if (event.key === less) change(size <= low ? 0 : Math.max(low, size - step))
    else if (event.key === more) change(size < low ? low : size + step)
    else if (event.key === 'Home') change(low)
    else if (event.key === 'End') change(high)
    else if (event.key === 'Enter' && collapsible) change(size > 0 ? 0 : opened.current)
    else return
    event.preventDefault()
  }

  return (
    <div
      {...rest}
      ref={root}
      className={className ? `dw-split ${className}` : 'dw-split'}
      data-direction={direction}
      data-dragging={dragging || undefined}
    >
      <div
        id={id}
        className="dw-split-pane"
        // Still mounted when closed, so what is in it is not lost.
        inert={size === 0}
        data-closed={size === 0 || undefined}
        style={{ flex: `0 0 calc((100% - ${DIVIDER}px) * ${size / 100})` }}
      >
        {first}
      </div>
      <Separator
        className="dw-split-divider"
        orientation={sideways ? 'vertical' : 'horizontal'}
        tabIndex={0}
        aria-label={label}
        aria-controls={id}
        aria-valuenow={Math.round(size)}
        aria-valuemin={collapsible ? 0 : Math.round(low)}
        aria-valuemax={Math.round(high)}
        aria-valuetext={`${Math.round(size)}%`}
        onKeyDown={onKeyDown}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          // Keeps the drag going over frames and outside the window.
          event.currentTarget.setPointerCapture(event.pointerId)
          grip.current = position(event) - (size / 100) * room
          setDragging(true)
        }}
        onPointerMove={(event) => {
          if (dragging && room > 0) change(((position(event) - grip.current) / room) * 100)
        }}
        onLostPointerCapture={() => setDragging(false)}
      >
        <Wire
          className="dw-split-wire"
          signal={size === 0 ? 'open' : dragging || focused ? 'lit' : 'idle'}
          options={WIRE}
        />
      </Separator>
      <div className="dw-split-pane dw-split-rest">{second}</div>
    </div>
  )
}
