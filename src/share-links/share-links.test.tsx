import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ShareLinks } from '.'

const url = 'https://notes.example/logs'
const targets = [
  { name: 'Mail', href: (u: string, t: string) => `mailto:?subject=${t}&body=${u}` },
  { name: 'Corkboard', href: (u: string) => `https://corkboard.example/?u=${u}` },
]
const share = (does: () => Promise<void>) =>
  Object.defineProperty(navigator, 'share', { value: vi.fn(does), configurable: true })

afterEach(() => {
  Reflect.deleteProperty(navigator, 'share')
  document.head.innerHTML = ''
})

describe('ShareLinks', () => {
  it('copies the link and says so', async () => {
    const user = userEvent.setup()
    render(<ShareLinks url={url} />)
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Link copied'))
    expect(await navigator.clipboard.readText()).toBe(url)
    expect(screen.queryByRole('button', { name: 'Share' })).toBeNull()
  })

  it('takes the canonical address of the page, without what was added to it', async () => {
    const user = userEvent.setup()
    document.head.innerHTML = `<link rel="canonical" href="${url}">`
    render(<ShareLinks />)
    await user.click(screen.getByRole('button', { name: 'Copy link' }))
    await waitFor(async () => expect(await navigator.clipboard.readText()).toBe(url))
  })

  it('shares the page that is open now, when a router has gone on to another', async () => {
    render(<ShareLinks targets={targets} />)
    const board = () => screen.getByRole('link', { name: /^Corkboard/ }).getAttribute('href')
    document.head.innerHTML = `<link rel="canonical" href="${url}/next">`
    await userEvent.hover(screen.getByRole('link', { name: /^Corkboard/ }))
    expect(board()).toBe(`https://corkboard.example/?u=${url}/next`)
  })

  it('opens the share sheet, and closing it is not a failure', async () => {
    share(async () => {
      throw new DOMException('closed', 'AbortError')
    })
    render(<ShareLinks url={url} title="Logs" />)
    await userEvent.click(screen.getByRole('button', { name: 'Share' }))
    expect(navigator.share).toHaveBeenCalledWith({ url, title: 'Logs' })
    expect(screen.queryByText('Not shared', { selector: '[role="status"]' })).toBeNull()
  })

  it('says when the sheet does not open', async () => {
    share(async () => {
      throw new DOMException('not here', 'NotAllowedError')
    })
    render(<ShareLinks url={url} />)
    await userEvent.click(screen.getByRole('button', { name: 'Share' }))
    await screen.findByText('Not shared', { selector: '[role="status"]' })
  })

  it('links to the targets, also in HTML made on a server', () => {
    render(<ShareLinks url={url} title="Logs" targets={targets} />)
    expect(screen.getByRole('link', { name: 'Mail' }).getAttribute('target')).toBeNull()
    const page = screen.getByRole('link', { name: 'Corkboard (opens in a new tab)' })
    expect(page.getAttribute('href')).toBe(`https://corkboard.example/?u=${url}`)
    expect(page.getAttribute('rel')).toBe('noopener noreferrer')

    const html = renderToStaticMarkup(<ShareLinks url={url} targets={targets} />)
    expect(html).toContain('https://corkboard.example')
    expect(html).not.toContain('<button')
    expect(renderToStaticMarkup(<ShareLinks targets={targets} />)).toBe('')
  })
})
