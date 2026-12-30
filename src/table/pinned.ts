import { type CSSProperties, type RefObject, useLayoutEffect } from 'react'

/** Where a column that stays in place stands: behind the ones before it. */
export const pinAt = (index: number) =>
  ({ '--dz-table-pin': index === 0 ? '0px' : `var(--dz-table-pin-${index}, 0px)` }) as CSSProperties

/**
 * Tells the styles how wide the columns are that stay in place, and when something is under them.
 * `columns` says which they are, and is empty when there are none.
 */
export function usePinned(box: RefObject<HTMLElement | null>, columns: string) {
  useLayoutEffect(() => {
    const view = box.current
    if (!view || columns === '') return
    const heads = [
      ...view.querySelectorAll<HTMLElement>(':scope > table > thead > tr > [data-pinned]'),
    ]
    const names = heads.map((_, i) => `--dz-table-pin-${i + 1}`)
    const measure = () => {
      let at = 0
      heads.forEach((head, i) => {
        // Not a rectangle, which is smaller while a dialog around it grows to its size.
        at += Number.parseFloat(getComputedStyle(head).width) || 0
        view.style.setProperty(names[i] ?? '', `${at}px`)
      })
      view.style.setProperty('--dz-table-pins', `${at}px`)
    }
    // Less than nothing on a page that is read from right to left.
    const look = () => view.toggleAttribute('data-under', Math.abs(view.scrollLeft) >= 1)
    const observer = new ResizeObserver(measure)
    for (const head of heads) observer.observe(head, { box: 'border-box' })
    view.addEventListener('scroll', look, { passive: true })
    measure()
    look()
    return () => {
      observer.disconnect()
      view.removeEventListener('scroll', look)
      view.removeAttribute('data-under')
      for (const name of [...names, '--dz-table-pins']) view.style.removeProperty(name)
    }
  }, [box, columns])
}
