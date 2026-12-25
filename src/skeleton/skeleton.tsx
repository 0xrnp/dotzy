import { type ComponentPropsWithoutRef, type CSSProperties, useLayoutEffect, useRef } from 'react'
import './skeleton.css'

export interface SkeletonProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children'> {
  /** Lines of text to stand in for. */
  lines?: number | undefined
  /** Any CSS width. */
  width?: CSSProperties['width'] | undefined
  /** Any CSS height. */
  height?: CSSProperties['height'] | undefined
}

/**
 * A placeholder. It is hidden from assistive technology, so set `aria-busy` on the region that is
 * loading and remove it when the content arrives.
 */
export function Skeleton({ lines = 1, width, height, className, style, ...rest }: SkeletonProps) {
  const box = useRef<HTMLDivElement>(null)
  // Several placeholders share one wave, wherever they stand and whenever they came.
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    element.style.setProperty('--dw-skeleton-x', `${-element.getBoundingClientRect().left}px`)
    for (const wave of element.getAnimations?.({ subtree: true }) ?? []) wave.startTime = 0
  }, [])
  return (
    <div
      {...rest}
      ref={box}
      aria-hidden="true"
      className={className ? `dw-skeleton ${className}` : 'dw-skeleton'}
      style={{ width, ...style }}
    >
      {Array.from({ length: lines }, (_, i) => `line ${i}`).map((key) => (
        <span key={key} className="dw-skeleton-bar" style={{ height }} />
      ))}
    </div>
  )
}
