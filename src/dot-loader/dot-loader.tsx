import type { ComponentPropsWithoutRef, CSSProperties } from 'react'
import { cssColor } from '../engine/palette'
import type { Tone } from '../engine/wire'
import { type DotLoaderShape, SHAPES } from './shapes'
import './dot-loader.css'

export interface DotLoaderProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  /** How it moves. */
  shape?: DotLoaderShape | undefined
  /** Width in pixels. */
  size?: number | undefined
  /** Said by assistive technology, not shown. Empty when the same words are beside it. */
  label?: string | undefined
  /** One of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/** Shows that something is on its way, for as long as it takes. Moves before scripts load. */
export function DotLoader({
  shape = 'wave',
  size = 24,
  label = 'Loading',
  color = 'busy',
  className,
  style,
  ...rest
}: DotLoaderProps) {
  const { width, height, dots } = SHAPES[shape]
  return (
    <span
      {...(label ? { role: 'status' } : { 'aria-hidden': true })}
      {...rest}
      className={className ? `dz-dot-loader ${className}` : 'dz-dot-loader'}
      data-shape={shape}
      style={{ color: cssColor(color), ...style }}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${width} ${height}`}
        width={size}
        height={(size * height) / width}
      >
        {dots.map(({ x, y, at, twice }) => (
          <circle
            key={`${x} ${y}`}
            cx={x}
            cy={y}
            r="0.4"
            data-twice={twice || undefined}
            // Before the first turn it is as if it had run for ever.
            style={{ '--dz-at': Math.round((at - 1) * 1000) / 1000 } as CSSProperties}
          />
        ))}
      </svg>
      {label ? <span className="dz-hidden">{label}</span> : null}
    </span>
  )
}
