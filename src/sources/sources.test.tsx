import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Dotwork } from '../look/provider'
import { SourceMark, Sources } from '.'
import { linkTo, siteOf, webLink } from './address'

const many = Array.from({ length: 9 }, (_, i) => ({
  id: `s${i}`,
  title: `Page ${i}`,
  url: `https://www.site${i}.example/x`,
}))
const target = (link: Element) => document.getElementById(link.getAttribute('href')?.slice(1) ?? '')

describe('Sources', () => {
  it('numbers from the data and links both ways', async () => {
    render(
      <Sources sources={many.slice(0, 2)}>
        <SourceMark id="s1" />
        <SourceMark id="s1" />
      </Sources>,
    )
    const [first, second] = screen.getAllByRole('link', { name: 'Source 2: Page 1' })
    expect(first?.textContent).toBe('[2]')
    expect(first && target(first)?.textContent).toContain('site1.example')
    const back = screen.getByRole('link', { name: 'Back to the text, source 2, place 2' })
    expect(target(back)).toBe(second)
  })

  it('shows the source to someone who comes with the keyboard', async () => {
    render(
      <Dotwork>
        <Sources sources={[{ id: 'a', title: 'A guide', excerpt: 'Slowly, at the root.' }]}>
          <SourceMark id="a" />
        </Sources>
      </Dotwork>,
    )
    await userEvent.tab()
    await waitFor(() =>
      expect(document.querySelector('[data-dw-portal]')?.textContent).toBe(
        'A guideSlowly, at the root.',
      ),
    )
  })

  it('folds a long list, and opens it for a mark that leads there', async () => {
    render(
      <Sources sources={many}>
        <SourceMark id="s8" />
      </Sources>,
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
    const mark = screen.getByRole('link', { name: 'Source 9: Page 8' })
    await userEvent.click(mark)
    expect(screen.getAllByRole('listitem')).toHaveLength(9)
    expect(target(mark)?.hidden).toBe(false)
    await userEvent.click(screen.getByRole('button', { name: 'Show fewer' }))
    expect(screen.getAllByRole('listitem')).toHaveLength(4)
  })

  it('waits for a source that has not come yet, and says so when it never does', () => {
    const page = (state: 'streaming' | 'done', sources = many.slice(0, 1)) => (
      <Sources sources={sources} state={state}>
        <SourceMark id="s1" />
      </Sources>
    )
    const { rerender } = render(page('streaming'))
    expect(screen.getByText('(source on its way)')).toBeTruthy()
    rerender(page('done'))
    expect(screen.getByText('(source not found)')).toBeTruthy()
    rerender(page('done', many.slice(0, 2)))
    expect(screen.getByRole('link', { name: 'Source 2: Page 1' })).toBeTruthy()
  })

  it('counts the same id once, and gives a name to what has none', () => {
    const twice = [
      { id: 'a', title: '' },
      { id: 'a', title: 'Again' },
      { id: 'b', title: 'Other' },
    ]
    render(
      <Sources sources={twice}>
        <SourceMark id="b" />
      </Sources>,
    )
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getByText('Untitled')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Source 2: Other' })).toBeTruthy()
  })

  it('links only to pages, whatever a model wrote', () => {
    expect(linkTo('https://a.example/?q=1:2')).toBe('https://a.example/?q=1:2')
    expect(linkTo('/docs/a:b')).toBe('/docs/a:b')
    for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'java\nscript:x', 'data:x']) {
      expect(linkTo(bad)).toBeUndefined()
    }
    expect(linkTo('')).toBeUndefined()
    expect(siteOf('https://%%%')).toBeUndefined()
    const urls = ['javascript:alert(1)', '//evil.example/x', '/\\evil.example', '/logout', 'notes']
    urls.push('https:evil', 'https://%%%', 'java\u0001script:x', 'ftp://a.example')
    for (const url of urls) expect(webLink(url)).toBeUndefined()
    render(<Sources sources={urls.map((url) => ({ id: url, title: 'Bad', url }))} />)
    expect(screen.queryByRole('link', { name: 'Bad' })).toBeNull()
  })

  it('has nothing after an answer without sources', () => {
    render(<Sources sources={[]}>Just an answer</Sources>)
    expect(screen.queryByRole('heading')).toBeNull()
  })

  it('shows characters that hide or turn the words of a source around', () => {
    const source = { id: 'a', title: 'A\u202Etitle', site: 'b\u200Bc', excerpt: 'd\u2066e' }
    render(<Sources sources={[source]} />)
    expect(screen.getByRole('listitem').textContent).toMatch(/A\\u202Etitle.*b\\u200Bc.*d\\u2066e/)
  })

  it('keeps the spaces inside an address, and leaves out what a browser does', () => {
    expect(webLink(' https://a.example/My File.pdf\n')).toBe('https://a.example/My File.pdf')
    expect(webLink('https://a.example/?q=hello world')).toBe('https://a.example/?q=hello world')
    expect(webLink('htt\nps://a.exa\tmple/')).toBe('https://a.example/')
    expect(linkTo('\u0000 /my file ')).toBe('/my file')
  })

  it('always says where a link really goes, beside what the source says', async () => {
    const source = { title: 'B', url: 'https://nature.example@www.evil.example/x' }
    render(
      <Dotwork>
        <Sources
          sources={[
            { ...source, id: 'a', site: 'nature.example' },
            { ...source, id: 'b', site: 'evil.example' },
            { id: 'c', title: 'C', site: 'A book' },
          ]}
        >
          <SourceMark id="a" />
        </Sources>
      </Dotwork>,
    )
    expect(
      screen
        .getAllByRole('listitem')
        .map((item) => item.querySelector('.dw-sources-about')?.textContent),
    ).toEqual(['B evil.example, nature.example', 'B evil.example', 'C A book'])
    await userEvent.tab()
    await waitFor(() =>
      expect(document.querySelector('[data-dw-portal]')?.textContent).toBe(
        'Bevil.example, nature.example',
      ),
    )
  })

  it('has opened the list before the browser goes to a source in it', () => {
    render(
      <Sources sources={many}>
        <SourceMark id="s8" />
      </Sources>,
    )
    const mark = screen.getByRole('link', { name: 'Source 9: Page 8' })
    let hidden: HTMLElement['hidden'] | undefined
    // The browser goes there right after the last one who hears of the click.
    const look = () => {
      hidden = target(mark)?.hidden
    }
    addEventListener('click', look, { once: true })
    mark.click()
    expect(hidden).toBe(false)
  })
})
