import { DirectionProvider } from '@base-ui/react/direction-provider'
import { Field } from '@base-ui/react/field'
import { Slider as Base } from '@base-ui/react/slider'
import { type ComponentProps, type ReactNode, useId, useRef } from 'react'
import { Messages, useHeld } from '../field/parts'
import { useDirection } from '../form/direction'
import { useTell } from '../form/tell'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import '../slider/slider.css'
import './range-slider.css'

/** The lower end first. */
export type Range = readonly [from: number, to: number]

type RootProps = ComponentProps<typeof Base.Root<readonly number[]>>

export interface RangeSliderProps
  extends Omit<
    RootProps,
    | 'className'
    | 'children'
    | 'render'
    | 'format'
    | 'locale'
    | 'orientation'
    | 'value'
    | 'defaultValue'
    | 'onValueChange'
    | 'onValueCommitted'
  > {
  className?: string | undefined
  label: ReactNode
  value?: Range | undefined
  /** Everything from `min` to `max` if left out. */
  defaultValue?: Range | undefined
  onValueChange?: ((value: Range) => void) | undefined
  /** Called when a thumb is let go, and after each key. For work that is too much while it moves. */
  onValueCommitted?: ((value: Range) => void) | undefined
  /** The lowest that can be chosen. */
  min?: number | undefined
  /** The highest that can be chosen. */
  max?: number | undefined
  /** Values are this far apart, counted from `min`. */
  step?: number | undefined
  /** How a value reads, on screen and to assistive technology. */
  format?: Intl.NumberFormatOptions | ((value: number) => string) | undefined
  /** How the numbers are written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
  /** Writes both ends as one text. */
  valueText?: ((from: string, to: string) => string) | undefined
  /** Names the thumb of the lower end, after the label. */
  fromLabel?: string | undefined
  /** Names the thumb of the upper end, after the label. */
  toLabel?: string | undefined
  description?: ReactNode
  error?: string | undefined
  /** A form gets it twice: the lower end first, then the upper. */
  name?: string | undefined
}

// Without a running head, because it is under the thumb.
const WIRE = { glow: 0, still: true } as const

/** In order and in reach, whatever the page gives. */
function clean([a, b]: Range, min: number, max: number): Range {
  const within = (n: number, otherwise: number) =>
    Number.isFinite(n) ? Math.min(Math.max(n, min), max) : otherwise
  const from = within(a, min)
  const to = within(b, max)
  return from <= to ? [from, to] : [to, from]
}

export function RangeSlider({
  label,
  className,
  value,
  min = 0,
  max = 100,
  defaultValue = [min, max],
  onValueChange,
  onValueCommitted,
  format,
  locale,
  valueText = (from, to) => `${from} to ${to}`,
  fromLabel = 'from',
  toLabel = 'to',
  description,
  error,
  name,
  disabled = false,
  thumbCollisionBehavior = 'none',
  ...rest
}: RangeSliderProps) {
  const [held, setHeld, ref] = useHeld<Range>(value, defaultValue)
  const range = clean(held, min, max)
  const [from, to] = range
  const lower = useTell(String(from))
  const upper = useTell(String(to))
  const track = useRef<HTMLDivElement>(null)
  const direction = useDirection(track)
  const id = useId()
  const message = disabled ? undefined : error || undefined

  const custom = typeof format === 'function' ? format : undefined
  const read = (formatted: string, n: number) => (custom ? custom(n) : formatted)
  const share = (n: number) => (max > min ? ((n - min) / (max - min)) * 100 : 0)
  const before = share(from)
  const after = 100 - share(to)
  const lit = direction === 'rtl' ? `${before}% 0 ${after}%` : `${after}% 0 ${before}%`

  return (
    <DirectionProvider direction={direction}>
      <Field.Root
        ref={ref}
        className={className ? `dz-range ${className}` : 'dz-range'}
        name={name}
        disabled={disabled}
        invalid={Boolean(message)}
      >
        <Base.Root<readonly number[]>
          {...rest}
          min={min}
          max={max}
          value={range}
          onValueChange={([a = min, b = max]) => {
            if (a !== from) lower.changed()
            if (b !== to) upper.changed()
            setHeld([a, b])
            onValueChange?.([a, b])
          }}
          onValueCommitted={([a = min, b = max]) => onValueCommitted?.([a, b])}
          locale={useLocale(locale)}
          thumbCollisionBehavior={thumbCollisionBehavior}
          {...(typeof format === 'object' ? { format } : {})}
          className="dz-slider"
        >
          <div className="dz-slider-head">
            <Base.Label>
              <span id={`${id}label`}>{label}</span>
            </Base.Label>
            <Base.Value className="dz-slider-value">
              {([a = '', b = '']) => valueText(read(a, from), read(b, to))}
            </Base.Value>
          </div>
          <Base.Control className="dz-slider-control">
            <Base.Track ref={track} className="dz-slider-track">
              <Wire
                className="dz-slider-wire"
                signal={message ? 'strained' : 'idle'}
                options={WIRE}
              />
              {/* The same wire again with all of it lit, and only the part between them shows. */}
              <Wire
                className="dz-slider-wire"
                signal={message ? 'strained' : 'lit'}
                value={1}
                options={WIRE}
                style={{ clipPath: `inset(0 ${lit})` }}
              />
              {[lower, upper].map(({ input }, i) => (
                <Base.Thumb
                  key={i === 0 ? 'from' : 'to'}
                  index={i}
                  inputRef={input}
                  className="dz-slider-thumb"
                  aria-labelledby={`${id}label ${id}${i}`}
                  getAriaValueText={read}
                >
                  <span id={`${id}${i}`} hidden>
                    {i === 0 ? fromLabel : toLabel}
                  </span>
                </Base.Thumb>
              ))}
            </Base.Track>
          </Base.Control>
        </Base.Root>
        <Messages description={description} message={message} />
      </Field.Root>
    </DirectionProvider>
  )
}
