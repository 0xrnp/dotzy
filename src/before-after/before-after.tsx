import { Slider } from '@base-ui/react/slider'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
  useState,
} from 'react'
import { Wire } from '../wire'
import './before-after.css'

export interface BeforeAfterProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'defaultValue'> {
  className?: string | undefined
  /** A picture or anything else. Both take the same place, so give them the same size. */
  before: ReactNode
  /** What is seen on the other side of the handle. */
  after: ReactNode
  /** How much of `before` shows, from 0 to 100. */
  value?: number | undefined
  defaultValue?: number | undefined
  onValueChange?: ((value: number) => void) | undefined
  beforeLabel?: string | undefined
  afterLabel?: string | undefined
  /** Names the edge. */
  label?: string | undefined
  /** Puts the place of the edge in words. */
  valueText?: ((value: number) => string) | undefined
}

/** For a hand. A key press moves it further. */
const FINE = 0.1
const STEP = 2
const BIG_STEP = 10
const WIRE = { taper: false, swell: 0.3, glow: 0 } as const
const WAYS: Partial<Record<string, number>> = {
  ArrowRight: 1,
  ArrowUp: 1,
  ArrowLeft: -1,
  ArrowDown: -1,
}

export function BeforeAfter({
  className,
  before,
  after,
  value: controlled,
  defaultValue = 50,
  onValueChange,
  beforeLabel = 'Before',
  afterLabel = 'After',
  label = 'Edge between before and after',
  valueText = (value) => `${value}% ${beforeLabel}`,
  style,
  ...rest
}: BeforeAfterProps) {
  const [own, setOwn] = useState(defaultValue)
  const [held, setHeld] = useState(false)
  const value = controlled ?? own
  const change = (next: number) => {
    setOwn(next)
    onValueChange?.(next)
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const way = WAYS[event.key]
    if (way === undefined) return
    event.preventDefault()
    const next = Math.round(value) + way * (event.shiftKey ? BIG_STEP : STEP)
    change(Math.min(100, Math.max(0, next)))
  }

  return (
    <div
      {...rest}
      className={className ? `dw-before-after ${className}` : 'dw-before-after'}
      style={{ '--dw-before-after-at': `${value}%`, ...style } as CSSProperties}
    >
      <div className="dw-before-after-side dw-before-after-first">{before}</div>
      <span className="dw-before-after-name">{beforeLabel}</span>
      <div className="dw-before-after-side dw-before-after-second">{after}</div>
      <span className="dw-before-after-name">{afterLabel}</span>
      {/* Over the two and not around them, so that what is in them can still be used. */}
      <Slider.Root<number>
        className="dw-before-after-slider"
        value={value}
        onValueChange={change}
        step={FINE}
        largeStep={BIG_STEP}
      >
        <Slider.Control className="dw-before-after-control">
          <Slider.Thumb
            className="dw-before-after-edge"
            aria-label={label}
            getAriaValueText={(_, now) => valueText(Math.round(now))}
            onKeyDown={onKeyDown}
            onFocus={() => setHeld(true)}
            onBlur={() => setHeld(false)}
          >
            <Wire className="dw-before-after-wire" signal={held ? 'lit' : 'idle'} options={WIRE} />
          </Slider.Thumb>
        </Slider.Control>
      </Slider.Root>
    </div>
  )
}
