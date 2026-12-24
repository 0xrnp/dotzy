import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { plainLink } from '../link/link'
import { Pagination } from '.'
import { pageSlots } from './range'

const button = (name: string) => screen.getByRole('button', { name })

function Pages({ onPageChange }: { onPageChange: (page: number) => void }) {
  const [page, setPage] = useState(1)
  return (
    <Pagination
      page={page}
      pageCount={2}
      onPageChange={(next) => {
        onPageChange(next)
        setPage(next)
      }}
    />
  )
}

describe('pageSlots', () => {
  it('copes with no, one, two and many pages', () => {
    expect(pageSlots(1, 0, false, 1)).toEqual([])
    expect(pageSlots(1, 1, false, 1)).toEqual([1])
    expect(pageSlots(2, 2, false, 1)).toEqual([1, 2])
    expect(pageSlots(1, 100, false, 1)).toEqual([1, 2, 3, 4, 5, 'after', 100])
    expect(pageSlots(50, 100, false, 1)).toEqual([1, 'before', 49, 50, 51, 'after', 100])
    expect(pageSlots(100, 100, false, 1)).toEqual([1, 'before', 96, 97, 98, 99, 100])
  })

  it('keeps the same number of slots, and never a gap for a single page', () => {
    for (const siblings of [0, 1, 2]) {
      for (let count = 2 * siblings + 6; count < 20; count++) {
        for (let page = 1; page <= count; page++) {
          const slots = pageSlots(page, count, false, siblings)
          expect(slots).toHaveLength(2 * siblings + 5)
          expect(slots).toContain(page)
          slots.forEach((slot, i) => {
            if (typeof slot === 'number') return
            expect(Number(slots[i + 1]) - Number(slots[i - 1])).toBeGreaterThan(2)
          })
        }
      }
    }
  })

  it('shows what is behind when the total is unknown', () => {
    expect(pageSlots(1, undefined, false, 1)).toEqual([1])
    expect(pageSlots(2, undefined, true, 1)).toEqual([1, 2, 'after'])
    expect(pageSlots(9, undefined, true, 1)).toEqual([1, 'before', 8, 9, 'after'])
  })
})

describe('Pagination', () => {
  it('moves by keyboard and keeps focus at the last page', async () => {
    const onPageChange = vi.fn()
    render(<Pages onPageChange={onPageChange} />)
    expect(button('Page 1').getAttribute('aria-current')).toBe('page')
    expect(button('Previous page').getAttribute('aria-disabled')).toBe('true')
    button('Next page').focus()
    await userEvent.keyboard('{Enter}')
    await userEvent.keyboard('{Enter}')
    expect(onPageChange.mock.calls).toEqual([[2]])
    expect(button('Page 2').getAttribute('aria-current')).toBe('page')
    expect(button('Next page').getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(button('Next page'))
  })

  it('does not announce gaps, and renders nothing for no pages', () => {
    const { rerender, container } = render(<Pagination page={5} pageCount={20} />)
    expect(screen.getAllByRole('listitem')).toHaveLength(7)
    rerender(<Pagination page={1} pageCount={0} />)
    expect(container.textContent).toBe('')
  })

  it('makes links with hrefFor, drawn by the given renderer', async () => {
    const onPageChange = vi.fn()
    render(
      <Pagination
        page={2}
        pageCount={3}
        hrefFor={(n) => `?page=${n}`}
        onPageChange={onPageChange}
        renderLink={(props) =>
          plainLink({
            ...props,
            rel: 'router',
            onClick: (event) => {
              props.onClick?.(event)
              event.preventDefault()
            },
          })
        }
      />,
    )
    const next = screen.getByRole('link', { name: 'Next page' })
    expect(next.getAttribute('href')).toBe('?page=3')
    expect(next.getAttribute('rel')).toBe('router')
    expect(screen.getByRole('link', { name: 'Page 2' }).getAttribute('aria-current')).toBe('page')
    await userEvent.click(next)
    expect(onPageChange).toHaveBeenCalledWith(3)
  })

  it('offers next only while there is more, when the total is unknown', () => {
    const { rerender } = render(<Pagination page={3} hasNext />)
    expect(button('Next page').getAttribute('aria-disabled')).toBeNull()
    rerender(<Pagination page={3} hasNext={false} />)
    expect(button('Next page').getAttribute('aria-disabled')).toBe('true')
  })
})
