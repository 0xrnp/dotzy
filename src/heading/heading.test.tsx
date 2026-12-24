import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Article } from '../article'
import { Heading } from '.'

afterEach(() => {
  vi.restoreAllMocks()
  location.hash = ''
})

describe('Heading', () => {
  it('is named by its words only, and its sign by what it does', () => {
    render(
      <Heading level={3}>
        What <code>renew()</code> does
      </Heading>,
    )
    const heading = screen.getByRole('heading', { level: 3, name: 'What renew() does' })
    expect(heading.id).toBe('what-renew-does')
    expect(
      screen.getByRole('link', { name: 'Copy the link to What renew() does' }).getAttribute('href'),
    ).toBe('#what-renew-does')
  })

  it('is listed by Contents, and the same words get different links', async () => {
    render(
      <Article title="Leases" contents>
        <Heading>Example</Heading>
        <Heading id="kept">Clocks</Heading>
        <Heading>Example</Heading>
        <Heading>Example</Heading>
      </Article>,
    )
    const nav = within(await screen.findByRole('navigation'))
    expect(
      nav.getAllByRole('link').map((link) => [link.getAttribute('href'), link.textContent]),
    ).toEqual([
      ['#example', 'Example'],
      ['#kept', 'Clocks'],
      ['#example-2', 'Example'],
      ['#example-3', 'Example'],
    ])
    expect(
      screen
        .getAllByRole('link', { name: 'Copy the link to Example' })
        .map((link) => link.getAttribute('href')),
    ).toEqual(['#example', '#example-2', '#example-3'])
  })

  it('never takes an id that was given, and is found by a link made to it before', () => {
    const into = vi.spyOn(Element.prototype, 'scrollIntoView')
    location.hash = '#clocks-2'
    render(
      <>
        <Heading>Clocks</Heading>
        <Heading id="clocks">Clocks</Heading>
      </>,
    )
    const [made, kept] = screen.getAllByRole('heading')
    expect([made?.id, kept?.id]).toEqual(['clocks-2', 'clocks'])
    expect(into.mock.contexts).toEqual([made])
  })

  it('copies its address with the keyboard and says so', async () => {
    const user = userEvent.setup()
    render(<Heading id="rule">The rule</Heading>)
    await user.tab()
    await user.keyboard('{Enter}')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Link copied'))
    expect(await navigator.clipboard.readText()).toBe(new URL('#rule', location.href).href)
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''), { timeout: 2500 })
  })

  it('puts the address in the address bar when it may not copy', async () => {
    const user = userEvent.setup()
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('not allowed'))
    render(<Heading id="rule">The rule</Heading>)
    await user.click(screen.getByRole('link'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toMatch(/^Not copied/))
    expect(location.hash).toBe('#rule')
    expect(document.activeElement).toBe(screen.getByRole('link'))
  })

  it('is a plain link to itself in HTML made on a server', () => {
    const html = renderToStaticMarkup(<Heading>The rule</Heading>)
    expect(html).toContain('id="the-rule"')
    expect(html).toContain('href="#the-rule"')
  })
})
