import { Slider as BaseSlider } from '@base-ui/react/slider'
import type { ComponentProps, ReactNode } from 'react'
import { Wire } from '../wire'
import './slider.css'

type RootProps = ComponentProps<typeof BaseSlider.Root<number>>

export interface SliderProps
  extends Omit<
    RootProps,
    'className' | 'children' | 'format' | 'value' | 'defaultValue' | 'onValueChange'
  > {
  className?: string | undefined
  label: ReactNode
  value?: number | undefined
  defaultValue?: number | undefined
  onValueChange?: RootProps['onValueChange']
  /** How the value reads, on screen and to assistive technology. */
  format?: Intl.NumberFormatOptions | ((value: number) => string) | undefined
}

// No running head, and a rate high enough to arrive within one frame.
const WIRE = { glow: 0 } as const
const AT_ONCE = 1e6

export function Slider({
  label,
  className,
  format,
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
      {...(typeof format === 'object' ? { format } : {})}
      className={className ? `ww-slider ${className}` : 'ww-slider'}
    >
      <div className="ww-slider-head">
        <BaseSlider.Label>{label}</BaseSlider.Label>
        <BaseSlider.Value className="ww-slider-value">
          {([formatted = ''], [value = min]) => read(formatted, value)}
        </BaseSlider.Value>
      </div>
      <BaseSlider.Control
        className="ww-slider-control"
        render={(props, { values: [value = min] }) => (
          <div {...props}>
            <BaseSlider.Track className="ww-slider-track">
              <Wire
                className="ww-slider-wire"
                value={max > min ? (value - min) / (max - min) : 0}
                rate={AT_ONCE}
                options={WIRE}
              />
              <BaseSlider.Thumb className="ww-slider-thumb" getAriaValueText={read} />
            </BaseSlider.Track>
          </div>
        )}
      />
    </BaseSlider.Root>
  )
}
