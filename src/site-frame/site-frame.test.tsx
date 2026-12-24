import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SiteFooter, SiteHeader, SiteSearch } from '.'

const links = [
  { label: 'Work', href: '#work' },
  { label: 'Writing', href: '#writing' },
]
const menu = () => screen.getByRole('button', { name: 'Menu' })

describe('SiteHeader', () => {
  it('starts with a link that takes the keyboard to the content', async () => {
    render(
      <>
        <SiteHeader name="Wren" links={links} />
        <main id="content">
          <button type="button">first in the content</button>
        </main>
      </>,
    )
    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('link', { name: 'Skip to content' }))
    await userEvent.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('main'))
    await userEvent.tab()
    expect(document.activeElement?.textContent).toBe('first in the content')
  })

  it('names the links and marks the current page', () => {
    render(<SiteHeader name="Wren" links={links} current="#writing" search="s" theme="t" />)
    const nav = within(screen.getByRole('navigation', { name: 'Main' }))
    expect(nav.getByRole('link', { current: 'page' }).textContent).toBe('Writing')
    expect(screen.getByRole('link', { name: 'Wren' }).getAttribute('href')).toBe('/')
  })

  it('opens a menu, and closes it with Escape or by following a link', async () => {
    render(<SiteHeader links={links} />)
    expect(menu().getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(menu())
    expect(menu().getAttribute('aria-expanded')).toBe('true')
    screen.getByRole('link', { name: 'Work' }).focus()
    await userEvent.keyboard('{Escape}')
    expect(menu().getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(menu())
    await userEvent.click(menu())
    await userEvent.click(screen.getByRole('link', { name: 'Work' }))
    expect(menu().getAttribute('aria-expanded')).toBe('false')
  })

  it('has its links and no menu in HTML made on a server', () => {
    const html = renderToStaticMarkup(<SiteHeader links={links} />)
    expect(html).toContain('href="#writing"')
    expect(html).not.toContain('<button')
  })
})

describe('SiteSearch', () => {
  it('finds pages and posts, and goes to the chosen one', async () => {
    const onNavigate = vi.fn()
    render(
      <SiteSearch
        pages={[{ title: 'Work', href: '/work', group: 'Pages', keywords: ['projects'] }]}
        posts={[
          { title: 'Torn writes', href: '/torn', date: '2026-11-02', tags: ['storage'] },
          { title: 'Birds', href: '/birds', date: '2025-03-08', summary: 'Names, not storage' },
        ]}
        onNavigate={onNavigate}
      />,
    )
    const found = () => screen.getAllByRole('option').map((option) => option.textContent)
    await userEvent.click(screen.getByRole('button', { name: /Search/ }))
    const input = await screen.findByRole('combobox', { name: 'Search' })
    await waitFor(() => expect(document.activeElement).toBe(input))
    await userEvent.keyboard('proj')
    expect(found()).toEqual(['Work'])
    await userEvent.clear(input)
    await userEvent.keyboard('stor')
    // A tag that starts with it beats a summary that has it somewhere.
    expect(found()).toEqual(['Torn writes', 'Birds'])
    await userEvent.keyboard('{Enter}')
    expect(onNavigate).toHaveBeenCalledWith('/torn')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})

describe('SiteFooter', () => {
  it('holds a few words and named links', () => {
    render(<SiteFooter links={links}>By hand.</SiteFooter>)
    const footer = within(screen.getByRole('contentinfo'))
    expect(footer.getByText('By hand.')).toBeTruthy()
    expect(footer.getByRole('navigation', { name: 'More' })).toBeTruthy()
  })
})
