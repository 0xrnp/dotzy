import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RenderLink } from '../link'
import { Wirework } from '../look/provider'
import { Breadcrumb } from '.'

const items = ['Home', 'Projects', 'Services', 'Checkout', 'Release'].map((label) => ({
  label,
  href: `/${label.toLowerCase()}`,
}))
const names = () => screen.getAllByRole('link').map((link) => link.textContent)

/** The test browser has no layout: every part is 100 wide, in a box of the given width. */
function room(width: number) {
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)
}

afterEach(() => vi.restoreAllMocks())

describe('Breadcrumb', () => {
  it('lists the path and marks the last page as current', () => {
    render(<Breadcrumb items={items} />)
    expect(screen.getByRole('navigation', { name: 'Breadcrumb' })).toBeTruthy()
    expect(names()).toEqual(['Home', 'Projects', 'Services', 'Checkout', 'Release'])
    expect(screen.getByRole('link', { name: 'Release' }).getAttribute('aria-current')).toBe('page')
    expect(screen.getByRole('link', { name: 'Home' }).getAttribute('aria-current')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('draws links with the given renderer', () => {
    const renderLink: RenderLink = (props) => <a data-router="" {...props} />
    render(<Breadcrumb items={items} renderLink={renderLink} />)
    for (const link of screen.getAllByRole('link')) {
      expect(link.hasAttribute('data-router')).toBe(true)
    }
  })

  it('folds only as much of the middle as it must, into a menu of links', async () => {
    room(450)
    render(
      <Wirework>
        <Breadcrumb items={items} />
      </Wirework>,
    )
    // Five parts need 500. Folding two and adding the button makes 400.
    expect(names()).toEqual(['Home', 'Checkout', 'Release'])
    const more = screen.getByRole('button', { name: 'Show more pages' })
    more.focus()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('menu')
    const folded = screen.getAllByRole('menuitem')
    expect(folded.map((item) => item.getAttribute('href'))).toEqual(['/projects', '/services'])
    await waitFor(() => expect(document.activeElement).toBe(folded[0]))
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(more))
  })

  it('never folds the first or the current page', () => {
    room(10)
    render(<Breadcrumb items={items} />)
    expect(names()).toEqual(['Home', 'Release'])
  })

  it('copes with one item and with none', () => {
    room(10)
    const { rerender } = render(<Breadcrumb items={items.slice(0, 1)} />)
    expect(names()).toEqual(['Home'])
    rerender(<Breadcrumb items={[]} />)
    expect(screen.queryByRole('link')).toBeNull()
  })
})
