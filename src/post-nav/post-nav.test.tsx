import { render, screen, within } from '@testing-library/react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { LinkProps } from '../link'
import { PostNav } from '.'

const previous = { title: 'Logs', href: '/logs' }
const next = { title: 'Queues', href: '/queues' }

describe('PostNav', () => {
  it('has real links that say which way they go', () => {
    render(<PostNav previous={previous} next={next} related={[{ ...next, readingTime: 5 }]} />)
    const nav = within(screen.getByRole('navigation', { name: 'More posts' }))
    expect(nav.getByRole('link', { name: 'Previous Logs' }).getAttribute('href')).toBe('/logs')
    expect(nav.getByRole('link', { name: 'Next Queues' }).getAttribute('rel')).toBe('next')
    const related = within(nav.getByRole('list', { name: 'Related' }))
    expect(related.getByRole('link', { name: 'Queues' }).getAttribute('href')).toBe('/queues')
    expect(related.getByText('5 min')).toBeTruthy()
  })

  it('draws all of them with the link of a router', () => {
    const renderLink = vi.fn((props: LinkProps) => <a {...props} data-router="" />)
    const { container } = render(
      <PostNav previous={previous} related={[next]} renderLink={renderLink} />,
    )
    expect(container.querySelectorAll('a[data-router]')).toHaveLength(2)
  })

  it('is nothing when there is nowhere to go, and is complete without scripts', () => {
    expect(renderToStaticMarkup(<PostNav />)).toBe('')
    expect(renderToStaticMarkup(<PostNav next={next} />)).toContain('href="/queues"')
  })
})
