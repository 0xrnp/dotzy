import type { ComponentPropsWithoutRef } from 'react'
import type { Tone } from '../engine/wire'
import { Panel } from './panel'

export interface DotDisplayProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  /** A few words. A line break starts a new line. */
  children: string
  /** Pixels from one dot to the next. A letter is 7 dots high. */
  size?: number | undefined
  /** The colour of a lit dot: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /**
   * Dots from left to right. As many as the text needs when left out, and never more than there is
   * room for. A longer text runs past. With calm motion it gets more lines instead.
   */
  columns?: number | undefined
}

/** Words and numbers on a display of dots. A new text comes in a wave. */
export function DotDisplay({
  children,
  size = 6,
  color = 'accent',
  columns,
  className,
  ...rest
}: DotDisplayProps) {
  return (
    <span {...rest} className={className ? `dz-dot-display ${className}` : 'dz-dot-display'}>
      <span className="dz-hidden">{children}</span>
      <Panel text={children} size={size} color={color} columns={columns} />
    </span>
  )
}
