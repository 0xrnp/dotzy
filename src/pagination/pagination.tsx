import type { ComponentPropsWithoutRef, MouseEvent, ReactNode } from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Wire } from '../wire'
import { pageSlots } from './range'
import './pagination.css'

export interface PaginationProps extends Omit<ComponentPropsWithoutRef<'nav'>, 'children'> {
  /** Counted from 1. */
  page: number
  /** Leave it out when the total is unknown, and give `hasNext`. */
  pageCount?: number | undefined
  hasNext?: boolean | undefined
  /** Without `hrefFor` the pages are buttons. */
  onPageChange?: ((page: number) => void) | undefined
  /** Makes the pages links. */
  hrefFor?: ((page: number) => string) | undefined
  renderLink?: RenderLink | undefined
  /** Pages shown on each side of the current one. */
  siblings?: number | undefined
  label?: string | undefined
  previousLabel?: string | undefined
  nextLabel?: string | undefined
  pageLabel?: ((page: number) => string) | undefined
}

const WIRE = { strands: 2, taper: false, swell: 0.4, glow: 0 } as const

export function Pagination({
  page,
  pageCount,
  hasNext = false,
  onPageChange,
  hrefFor,
  renderLink = plainLink,
  siblings = 1,
  label = 'Pagination',
  previousLabel = 'Previous page',
  nextLabel = 'Next page',
  pageLabel = (n) => `Page ${n}`,
  className,
  ...rest
}: PaginationProps) {
  if (pageCount !== undefined && pageCount < 1) return null
  const current = Math.min(Math.max(1, page), pageCount ?? Number.POSITIVE_INFINITY)
  const more = pageCount === undefined ? hasNext : current < pageCount

  const control = (target: number, name: string, content: ReactNode, off = false) => {
    const here = target === current && !off
    const inside = (
      <>
        {content}
        {here ? <Wire className="ww-pagination-wire" signal="done" options={WIRE} /> : null}
      </>
    )
    const shared = {
      className: 'ww-pagination-page',
      'aria-label': name,
      'aria-current': here ? ('page' as const) : undefined,
    }
    if (hrefFor && !off) {
      return renderLink({
        ...shared,
        href: hrefFor(target),
        onClick: (event: MouseEvent) => {
          // A press that opens a new tab leaves this page where it is.
          if (event.metaKey || event.ctrlKey || event.shiftKey) return
          onPageChange?.(target)
        },
        children: inside,
      })
    }
    return (
      // Not `disabled`, so that focus stays when the last page is reached.
      <button
        {...shared}
        type="button"
        aria-disabled={off || undefined}
        onClick={() => {
          if (!off && !here) onPageChange?.(target)
        }}
      >
        {inside}
      </button>
    )
  }

  return (
    <nav
      {...rest}
      aria-label={label}
      className={className ? `ww-pagination ${className}` : 'ww-pagination'}
    >
      <ul>
        <li key="previous">
          {control(current - 1, previousLabel, <span aria-hidden="true">‹</span>, current <= 1)}
        </li>
        {pageSlots(current, pageCount, hasNext, siblings).map((slot) =>
          typeof slot === 'number' ? (
            <li key={slot}>{control(slot, pageLabel(slot), slot)}</li>
          ) : (
            <li key={slot} className="ww-pagination-gap" aria-hidden="true">
              …
            </li>
          ),
        )}
        <li key="next">
          {control(current + 1, nextLabel, <span aria-hidden="true">›</span>, !more)}
        </li>
      </ul>
    </nav>
  )
}
