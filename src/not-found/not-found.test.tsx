import { fireEvent, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { afterEach, describe, expect, it } from 'vitest'
import { stop } from '../dot-board/canvas.test.helper'
import { NotFound } from '.'

afterEach(stop)

const play = () => screen.getByRole('button', { name: 'Play a game while you are here' })
const cut = (container: HTMLElement) =>
  container.querySelector('.dz-not-found-cut')?.getAttribute('data-signal')

describe('NotFound', () => {
  it('says the number, what happened and the way home', () => {
    const { container } = render(<NotFound />)
    expect(container.querySelector('.dz-not-found-code')?.textContent).toBe('404')
    expect(screen.getByRole('heading', { level: 1, name: 'This page is not here' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Go home' }).getAttribute('href')).toBe('/')
  })

  it('takes every word, the address and the level from the page', () => {
    const { container } = render(
      <NotFound
        code={410}
        title="Gone"
        homeHref="/start"
        homeLabel="Start again"
        headingLevel={2}
        playLabel="Snake"
      >
        It was removed.
      </NotFound>,
    )
    expect(container.querySelector('.dz-not-found-code')?.textContent).toBe('410')
    expect(screen.getByRole('heading', { level: 2, name: 'Gone' })).toBeTruthy()
    expect(screen.getByText('It was removed.')).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Start again' }).getAttribute('href')).toBe('/start')
    expect(screen.getByRole('button', { name: 'Snake' })).toBeTruthy()
  })

  it('shows 404 for a number that is none', () => {
    const { container } = render(<NotFound code={Number.NaN} />)
    expect(container.querySelector('.dz-not-found-code')?.textContent).toBe('404')
  })

  it('gives everything a router needs to its link', () => {
    render(
      <NotFound
        homeHref="/in"
        renderLink={(props) => (
          <a {...props} data-router href={`/app${props.href}`}>
            {props.children}
          </a>
        )}
      />,
    )
    const home = screen.getByRole('link', { name: 'Go home' })
    expect(home.getAttribute('href')).toBe('/app/in')
    expect(home.className).toContain('dz-not-found-home')
  })

  it('joins the cut wire while the way home is pointed at or focused', () => {
    const { container } = render(<NotFound />)
    const home = screen.getByRole('link', { name: 'Go home' })
    expect(cut(container)).toBe('open')
    fireEvent.pointerEnter(home)
    expect(cut(container)).toBe('lit')
    fireEvent.pointerLeave(home)
    expect(cut(container)).toBe('open')
    fireEvent.focus(home)
    expect(cut(container)).toBe('lit')
    fireEvent.blur(home)
    expect(cut(container)).toBe('open')
  })

  it('has the search it is given', () => {
    render(<NotFound search={<input type="search" aria-label="Find a page" />} />)
    expect(screen.getByRole('searchbox', { name: 'Find a page' })).toBeTruthy()
  })

  it('brings out the game at a press, gives it the keys, and puts it away again', () => {
    render(<NotFound />)
    expect(screen.queryByRole('application')).toBeNull()
    expect(play().getAttribute('aria-expanded')).toBe('false')
    const button = play()
    fireEvent.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(screen.getByRole('application', { name: 'Snake' }))
    const box = document.getElementById(button.getAttribute('aria-controls') ?? '')
    expect(box?.contains(document.activeElement)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'Put the game away' }))
    expect(screen.queryByRole('application')).toBeNull()
  })

  it('brings out a game of the page instead, and focuses the first thing in it', () => {
    render(<NotFound game={<button type="button">Roll</button>} />)
    fireEvent.click(play())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Roll' }))
  })

  it('offers no game when the page wants none', () => {
    render(<NotFound game={null} />)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('renders on a server with its link, and without a button that does nothing', () => {
    const html = renderToString(<NotFound className="mine" />)
    expect(html).toContain('dz-not-found mine')
    expect(html).toContain('href="/"')
    expect(html).not.toContain('<button')
  })
})
