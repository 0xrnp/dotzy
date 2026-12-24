import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Article, Contents } from '.'

afterEach(() => vi.restoreAllMocks())

/** The test browser lays nothing out, so each heading is told where it is. */
function place(tops: Record<string, number>) {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    return new DOMRect(0, tops[this.id] ?? 0, 0, 0)
  })
}
const current = () =>
  document.querySelector('[aria-current="location"]')?.getAttribute('href') ?? null

describe('Article', () => {
  it('shows its title, dates, reading time and tags', () => {
    render(
      <Article
        title="Logs"
        summary="Short"
        date="2026-11-02"
        updated="not a date"
        readingTime={4}
        tags={['db']}
      >
        <p>body</p>
      </Article>,
    )
    expect(screen.getByRole('heading', { level: 1, name: 'Logs' })).toBeDefined()
    expect(screen.getByText('02 Nov 2026').getAttribute('datetime')).toBe('2026-11-02')
    expect(screen.getByText('not a date')).toBeDefined()
    expect(screen.getByText('4 min read')).toBeDefined()
    expect(within(screen.getByRole('list', { name: 'Tags' })).getByText('db')).toBeDefined()
  })

  it('lists headings, giving ids to those without one', async () => {
    render(
      <Article title="Logs" contents>
        <h2>The rule</h2>
        <h2 id="kept">After a crash</h2>
        <h3>The rule</h3>
        <h4>too deep</h4>
      </Article>,
    )
    const nav = await screen.findByRole('navigation', { name: 'On this page' })
    expect(
      within(nav)
        .getAllByRole('link')
        .map((link) => link.getAttribute('href')),
    ).toEqual(['#the-rule', '#kept', '#the-rule-2'])
  })

  it('marks the heading being read as the page scrolls', async () => {
    const tops = { a: 50, b: 500, c: 900 }
    place(tops)
    render(
      <Article title="Logs" contents>
        <h2 id="a">A</h2>
        <h2 id="b">B</h2>
        <h2 id="c">C</h2>
      </Article>,
    )
    await waitFor(() => expect(current()).toBe('#a'))
    Object.assign(tops, { a: -800, b: -300, c: 100 })
    act(() => {
      document.dispatchEvent(new Event('scroll'))
    })
    await waitFor(() => expect(current()).toBe('#c'))
    Object.assign(tops, { c: 600 })
    act(() => {
      document.dispatchEvent(new Event('scroll'))
    })
    await waitFor(() => expect(current()).toBe('#b'))
  })

  it('opens and closes as a disclosure, closing after a link is followed', async () => {
    render(<Contents headings={[{ id: 'a', text: 'A', level: 2 }]} />)
    const toggle = screen.getByRole('button', { name: 'On this page' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await userEvent.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    await userEvent.click(screen.getByRole('link', { name: 'A' }))
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
  })

  it('is complete in HTML made on a server, given the headings', () => {
    const html = renderToStaticMarkup(
      <Contents headings={[{ id: 'a', text: 'First part', level: 2 }]} />,
    )
    expect(html).toContain('href="#a"')
    expect(html).not.toContain('<button')
  })

  it('draws nothing when there are no headings', () => {
    render(<Contents headings={[]} />)
    expect(screen.queryByRole('navigation')).toBeNull()
  })
})
