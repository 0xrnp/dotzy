import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { type Project, ProjectList } from '.'

const projects: Project[] = [
  {
    title: 'Candlestub',
    summary: 'A log',
    tags: ['storage'],
    href: '/candlestub',
    facts: [{ label: 'Size', value: '1,900 lines' }],
  },
  { title: 'Pigeonhole', summary: 'A queue', tags: ['queues', 'storage'], repo: '/pigeonhole.git' },
  { title: 'Lull', summary: 'Nothing', tags: ['queues'] },
]
const titles = () => screen.getAllByRole('heading').map((heading) => heading.textContent)
const live = <output>live piece</output>

describe('ProjectList', () => {
  it('gives the first project the room, and opens the others in place', async () => {
    render(<ProjectList projects={projects} live={live} />)
    expect(titles()).toEqual(['Candlestub', 'Pigeonhole', 'Lull'])
    expect(screen.getByText('live piece')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Visit Candlestub' }).getAttribute('href')).toBe(
      '/candlestub',
    )
    const row = screen.getByText('A queue').closest('details')
    expect(row?.open).toBe(false)
    await userEvent.click(screen.getByText('A queue'))
    expect(row?.open).toBe(true)
    expect(
      within(row ?? document.body).getByRole('link', { name: 'Source Pigeonhole' }),
    ).toBeTruthy()
  })

  it('does not offer to open a project with nothing more to say', () => {
    render(<ProjectList projects={projects} />)
    expect(screen.getByText('Nothing').closest('details')).toBeNull()
  })

  it('filters by tag, says how many are left, and shows all again', async () => {
    const onTagChange = vi.fn()
    render(<ProjectList projects={projects} live={live} onTagChange={onTagChange} />)
    const tags = within(screen.getByRole('group', { name: 'Show projects about' }))
    expect(tags.getAllByRole('button').map((tag) => tag.textContent)).toEqual([
      'All',
      'storage',
      'queues',
    ])
    expect(tags.getByRole('button', { pressed: true }).textContent).toBe('All')
    await userEvent.click(tags.getByRole('button', { name: 'queues' }))
    expect(titles()).toEqual(['Pigeonhole', 'Lull'])
    // It belongs to the first project, which is not here now.
    expect(screen.queryByText('live piece')).toBeNull()
    expect(screen.getByRole('status', { name: '' }).textContent).toBe('2 projects')
    // Pressing the chosen tag again lets go of it.
    await userEvent.click(tags.getByRole('button', { name: 'queues' }))
    expect(titles()).toHaveLength(3)
    expect(onTagChange.mock.calls).toEqual([['queues'], [null]])
  })

  it('shows the tag it is told to', () => {
    render(<ProjectList projects={projects} tag="storage" />)
    expect(titles()).toEqual(['Candlestub', 'Pigeonhole'])
  })

  it('has everything in HTML made on a server, and no buttons that do nothing', () => {
    const html = renderToStaticMarkup(<ProjectList projects={projects} />)
    expect(html).toContain('/pigeonhole.git')
    expect(html).not.toContain('<button')
  })

  it('says when there is nothing', () => {
    render(<ProjectList projects={[]} />)
    expect(screen.getByText('No projects yet')).toBeTruthy()
  })
})
