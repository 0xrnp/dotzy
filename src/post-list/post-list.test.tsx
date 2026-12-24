import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { type Post, PostList } from '.'

const posts: Post[] = [
  { title: 'Birds', href: '/birds', date: '2025-12-31', tags: ['teams'] },
  {
    title: 'Torn writes',
    href: '/torn',
    date: '2026-11-02',
    summary: 'Déjà vu on disk',
    tags: ['storage'],
    readingTime: 7,
    series: { name: 'Power cuts', part: 2, of: 4 },
  },
  { title: 'Someday', href: '/someday', date: 'soon' },
  { title: 'Logs', href: '/logs', date: '2026-01-01', tags: ['storage'] },
]
const titles = () => screen.queryAllByRole('link').map((link) => link.textContent)
const search = () => screen.getByRole('searchbox', { name: 'Search posts' })

describe('PostList', () => {
  it('groups by year, newest first, and keeps what has no date', () => {
    render(<PostList posts={posts} />)
    const years = screen.getAllByRole('region').map((year) => ({
      year: within(year).getByRole('heading', { level: 3 }).textContent,
      posts: within(year)
        .getAllByRole('link')
        .map((link) => link.textContent),
    }))
    expect(years).toEqual([
      { year: '2026', posts: ['Torn writes', 'Logs'] },
      { year: '2025', posts: ['Birds'] },
      { year: 'No date', posts: ['Someday'] },
    ])
    expect(screen.getByText('02 Nov').getAttribute('datetime')).toBe('2026-11-02')
    expect(screen.getByText('7 min')).toBeTruthy()
    expect(screen.getByText('Power cuts, part 2 of 4')).toBeTruthy()
  })

  it('finds every word anywhere, without minding accents or case', async () => {
    render(<PostList posts={posts} searchable />)
    await userEvent.type(search(), 'DEJA cuts')
    expect(titles()).toEqual(['Torn writes'])
    expect(screen.getByRole('status').textContent).toBe('1 post')
    await userEvent.type(search(), ' birds')
    expect(titles()).toEqual([])
    await userEvent.click(screen.getByRole('button', { name: 'Show all posts' }))
    expect(titles()).toHaveLength(4)
    expect(search()).toHaveProperty('value', '')
  })

  it('narrows a search by tag', async () => {
    render(<PostList posts={posts} searchable />)
    await userEvent.click(screen.getByRole('button', { name: 'storage' }))
    expect(titles()).toEqual(['Torn writes', 'Logs'])
    await userEvent.type(search(), 'log')
    expect(titles()).toEqual(['Logs'])
  })

  it('is a list of plain links in HTML made on a server', () => {
    const html = renderToStaticMarkup(<PostList posts={posts} searchable />)
    for (const { href } of posts) expect(html).toContain(`href="${href}"`)
    expect(html).not.toMatch(/<(button|input)/)
  })

  it('says when nothing is written', () => {
    render(<PostList posts={[]} searchable />)
    expect(screen.getByText('Nothing written yet')).toBeTruthy()
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})
