import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { hydrateRoot } from 'react-dom/client'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { Marquee } from '.'

/** The test browser lays nothing out, so a row of 200 in a view of 500 is said here. */
let width = '200px'
beforeEach(() => {
  width = '200px'
  const real = window.getComputedStyle.bind(window)
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = real(element, pseudo)
    if (!element.matches('.dz-marquee-set')) return style
    return new Proxy(style, { get: (_, name) => (name === 'width' ? width : undefined) })
  })
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(500)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(500)
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(800)
})
afterEach(() => {
  vi.restoreAllMocks()
})

const links = [1, 2].map((n) => (
  <a key={n} href={`#${n}`}>
    place {n}
  </a>
))
const row = (container: Element) => container.querySelector('.dz-marquee')
const copies = (container: Element) => [...container.querySelectorAll('[data-copy]')]

describe('Marquee', () => {
  it('covers the view with copies that only the eye meets', () => {
    const { container } = render(<Marquee label="Works with">{links}</Marquee>)
    expect(copies(container)).toHaveLength(3)
    expect(screen.getAllByRole('listitem')).toHaveLength(2)
    expect(screen.getAllByRole('link')).toHaveLength(2)
    expect(copies(container).every((copy) => copy.hasAttribute('inert'))).toBe(true)
    expect(row(container)?.hasAttribute('data-running')).toBe(true)
  })

  it('covers a wide view with one small thing, and does not try with one of no width', () => {
    width = '20px'
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(2560)
    const { container } = render(<Marquee label="Works with">{links.slice(0, 1)}</Marquee>)
    expect(copies(container)).toHaveLength(128)
    width = '0.01px'
    const thin = render(<Marquee label="Works with">{links.slice(0, 1)}</Marquee>)
    expect(copies(thin.container).length).toBeLessThan(700)
  })

  it('stops and starts by a button that says what it does', async () => {
    const { container } = render(<Marquee label="Works with">{links}</Marquee>)
    await userEvent.click(screen.getByRole('button', { name: 'Pause' }))
    expect(row(container)?.hasAttribute('data-running')).toBe(false)
    expect(screen.getByRole('region', { name: 'Works with' }).tabIndex).toBe(0)
    await userEvent.click(screen.getByRole('button', { name: 'Play' }))
    expect(row(container)?.hasAttribute('data-running')).toBe(true)
  })

  it('stands still while the keyboard is on something in it', () => {
    const { container } = render(<Marquee label="Works with">{links}</Marquee>)
    const link = screen.getByRole('link', { name: 'place 2' })
    vi.spyOn(link, 'matches').mockReturnValue(true)
    act(() => link.focus())
    expect(row(container)?.hasAttribute('data-running')).toBe(false)
    act(() => link.blur())
    expect(row(container)?.hasAttribute('data-running')).toBe(true)
  })

  it('lets a pointer press a copy, and closes them before the keyboard moves on', () => {
    const { container } = render(<Marquee label="Works with">{links}</Marquee>)
    fireEvent.pointerEnter(screen.getByRole('region'))
    expect(copies(container).some((copy) => copy.hasAttribute('inert'))).toBe(false)
    fireEvent.keyDown(document.body, { key: 'Tab' })
    expect(copies(container).every((copy) => copy.hasAttribute('inert'))).toBe(true)
  })

  it.each([
    ['calm motion', 'calm', 40],
    ['no motion', 'off', 40],
    ['no speed', 'lively', 0],
  ] as const)('is a row to scroll with %s', (_, motion, speed) => {
    const { container } = render(
      <Dotzy motion={motion}>
        <Marquee label="Works with" speed={speed}>
          {links}
        </Marquee>
      </Dotzy>,
    )
    expect(copies(container)).toHaveLength(0)
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByRole('region').tabIndex).toBe(0)
  })

  it.each([Number.NaN, Number.POSITIVE_INFINITY, -5])('takes a speed and a gap of %s', (bad) => {
    const { container } = render(
      <Marquee label="Works with" speed={bad} gap={bad}>
        {links}
      </Marquee>,
    )
    expect(container.querySelector('.dz-marquee')?.getAttribute('style')).not.toMatch(/NaN|Inf/)
  })

  it('is quiet when there is nothing in it', () => {
    const { container } = render(<Marquee label="Works with" />)
    expect(copies(container)).toHaveLength(0)
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('runs after a server has drawn it', () => {
    const page = <Marquee label="Works with">{links}</Marquee>
    const box = document.body.appendChild(document.createElement('div'))
    box.innerHTML = renderToString(page)
    expect(row(box)?.hasAttribute('data-running')).toBe(false)
    let leave = () => {}
    act(() => {
      const root = hydrateRoot(box, page)
      leave = () => root.unmount()
    })
    expect(row(box)?.hasAttribute('data-running')).toBe(true)
    act(leave)
    box.remove()
  })
})
