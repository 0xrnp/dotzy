import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { Dotwork } from '../look/provider'
import { Definition, FootnoteRef, Footnotes, SideNote } from '.'

const items = [
  { id: 'a', content: 'first note' },
  { id: 'b', content: 'second note' },
]
const target = (link: Element) => document.getElementById(link.getAttribute('href')?.slice(1) ?? '')

describe('SideNote', () => {
  it('opens in place from its mark', async () => {
    render(
      <p>
        text
        <SideNote>aside words</SideNote>
      </p>,
    )
    const mark = screen.getByRole('button', { name: 'Side note' })
    expect(mark.getAttribute('aria-expanded')).toBe('false')
    mark.focus()
    await userEvent.keyboard('{Enter}')
    expect(mark.getAttribute('aria-expanded')).toBe('true')
    expect(document.getElementById(mark.getAttribute('aria-controls') ?? '')?.textContent).toBe(
      'aside words',
    )
  })

  it('shows the note with no button without scripts, in markup a paragraph may hold', () => {
    const html = renderToStaticMarkup(<SideNote>aside words</SideNote>)
    expect(html).toContain('aside words')
    expect(html).not.toMatch(/<(button|div|p|aside)[ >]/)
  })
})

describe('Footnotes', () => {
  it('numbers in the order of the list, and links both ways', async () => {
    render(
      <Footnotes items={items}>
        <p>
          <FootnoteRef id="b" />
          <FootnoteRef id="a" />
          <FootnoteRef id="b" />
        </p>
      </Footnotes>,
    )
    const marks = screen.getAllByRole('link', { name: /^Footnote/ })
    expect(marks.map((mark) => mark.textContent)).toEqual(['2', '1', '2'])
    expect(new Set(marks.map((mark) => mark.id)).size).toBe(3)
    for (const mark of marks) expect(target(mark)?.textContent).toContain('note')
    const entry = target(marks[0] as Element) as HTMLElement
    await waitFor(() => expect(within(entry).getAllByRole('link')).toHaveLength(2))
    expect(within(entry).getAllByRole('link').map(target)).toEqual([marks[0], marks[2]])
  })

  it('has a way back in server HTML too', () => {
    const html = renderToStaticMarkup(
      <Footnotes items={items}>
        <FootnoteRef id="a" />
      </Footnotes>,
    )
    const id = /<a id="([^"]+)"/.exec(html)?.[1]
    expect(html).toContain(`href="#${id}"`)
  })

  it('says when a mark has no note', () => {
    render(
      <Footnotes items={[]}>
        <FootnoteRef id="nope" />
      </Footnotes>,
    )
    expect(screen.getByText(/missing footnote/).textContent).toContain('nope')
    expect(screen.queryByRole('heading')).toBeNull()
  })
})

describe('Definition', () => {
  const view = () =>
    render(
      <Dotwork>
        <p>
          <Definition meaning="asks for the disk">fsync</Definition>
        </p>
        <button type="button">next</button>
      </Dotwork>,
    )
  const popup = () => document.querySelector('.dw-term-popup')

  it('is described to assistive technology without opening', () => {
    view()
    const term = screen.getByRole('button', { name: 'fsync' })
    const said = document.getElementById(term.getAttribute('aria-describedby') ?? '')
    expect(said?.textContent).toContain('asks for the disk')
  })

  it('explains itself on focus, keeps explaining after Enter, and closes on leaving', async () => {
    view()
    await userEvent.tab()
    await waitFor(() => expect(popup()?.textContent).toBe('asks for the disk'))
    expect(screen.getByRole('dialog', { name: 'fsync' })).toBe(popup())
    await userEvent.keyboard('{Enter}')
    expect(popup()).not.toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'fsync' }))
    await userEvent.tab()
    await waitFor(() => expect(popup()).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'next' }))
  })

  it('opens on a press and closes on Escape', async () => {
    view()
    await userEvent.click(screen.getByRole('button', { name: 'fsync' }))
    await waitFor(() => expect(popup()).not.toBeNull())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(popup()).toBeNull())
  })
})
