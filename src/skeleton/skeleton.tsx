import type { ComponentPropsWithoutRef, CSSProperties } from 'react'
import './skeleton.css'

export interface SkeletonProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  /** Lines of text to stand in for. */
  lines?: number | undefined
  width?: CSSProperties['width'] | undefined
  height?: CSSProperties['height'] | undefined
}

/**
 * A placeholder. It is hidden from assistive technology, so set `aria-busy` on the region that is
 * loading and remove it when the content arrives.
 */
export function Skeleton({ lines = 1, width, height, className, style, ...rest }: SkeletonProps) {
  return (
    <div
      {...rest}
      aria-hidden="true"
      className={className ? `ww-skeleton ${className}` : 'ww-skeleton'}
      style={{ width, ...style }}
    >
      {Array.from({ length: lines }, (_, i) => `line ${i}`).map((key) => (
        <span key={key} className="ww-skeleton-bar ww-fill" style={{ height }} />
      ))}
    </div>
  )
}
