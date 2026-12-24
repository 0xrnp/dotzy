import { Slider as BaseSlider } from '@base-ui/react/slider'
import type { ComponentProps, ReactNode } from 'react'
import { useLocale } from '../look/locale'
import { Wire } from '../wire'
import './slider.css'

type RootProps = ComponentProps<typeof BaseSlider.Root<number>>

export interface SliderProps
  extends Omit<
    RootProps,
    'className' | 'children' | 'format' | 'locale' | 'value' | 'defaultValue' | 'onValueChange'
  > {
  className?: string | undefined
  label: ReactNode
  value?: number | undefined
  defaultValue?: number | undefined
  onValueChange?: RootProps['onValueChange']
  /** How the value reads, on screen and to assistive technology. */
  format?: Intl.NumberFormatOptions | ((value: number) => string) | undefined
  /** How the number is written, such as `en-IN`. The page's own `locale` if left out. */
  locale?: string | undefined
}

// No running head, and a rate high enough to arrive within one frame.
const WIRE = { glow: 0 } as const
const AT_ONCE = 1e6

export function Slider({
  label,
  className,
  format,
  locale,
  min = 0,
  max = 100,
  defaultValue = min,
  ...rest
}: SliderProps) {
  const custom = typeof format === 'function' ? format : undefined
  const read = (formatted: string, value: number) => (custom ? custom(value) : formatted)
  return (
    <BaseSlider.Root<number>
      {...rest}
      min={min}
      max={max}
      defaultValue={defaultValue}
      locale={useLocale(locale)}
      {...(typeof format === 'object' ? { format } : {})}
      className={className ? `dw-slider ${className}` : 'dw-slider'}
    >
      <div className="dw-slider-head">
        <BaseSlider.Label>{label}</BaseSlider.Label>
        <BaseSlider.Value className="dw-slider-value">
          {([formatted = ''], [value = min]) => read(formatted, value)}
        </BaseSlider.Value>
      </div>
      <BaseSlider.Control
        className="dw-slider-control"
        render={(props, { values: [value = min] }) => (
          <div {...props}>
            <BaseSlider.Track className="dw-slider-track">
              <Wire
                className="dw-slider-wire"
                value={max > min ? (value - min) / (max - min) : 0}
                rate={AT_ONCE}
                options={WIRE}
              />
              <BaseSlider.Thumb className="dw-slider-thumb" getAriaValueText={read} />
            </BaseSlider.Track>
          </div>
        )}
      />
    </BaseSlider.Root>
  )
}
