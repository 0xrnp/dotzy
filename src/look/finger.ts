import type { TouchEvent, TouchEventHandler } from 'react'

export interface Spot {
  clientX: number
  clientY: number
}

interface Theirs<E> {
  onTouchStart?: TouchEventHandler<E> | undefined
  onTouchMove?: TouchEventHandler<E> | undefined
  onTouchEnd?: TouchEventHandler<E> | undefined
  onTouchCancel?: TouchEventHandler<E> | undefined
}

/**
 * Keeps the dots with a finger, also with one that is scrolling the page: touch events go on there,
 * where pointer events stop. React listens to them passively, so scrolling is never held back.
 */
export function followFinger<E>(point: (at: Spot | null) => void, theirs: Theirs<E> = {}) {
  const on = (handler: TouchEventHandler<E> | undefined) => (event: TouchEvent<E>) => {
    handler?.(event)
    point(event.touches[0] ?? null)
  }
  return {
    onTouchStart: on(theirs.onTouchStart),
    onTouchMove: on(theirs.onTouchMove),
    onTouchEnd: on(theirs.onTouchEnd),
    onTouchCancel: on(theirs.onTouchCancel),
  }
}
