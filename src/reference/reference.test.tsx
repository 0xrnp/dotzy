import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Wirework } from '../look/provider'
import { Cite, References } from '.'

const sources = [
  { id: 'a', title: 'First', authors: ['A', 'B'], year: 2025, url: 'https://example.com' },
  { id: 'b', title: 'Second', authors: 'C', year: 2024 },
]
const target = (link: Element) => document.getElementById(link.getAttribute('href')?.slice(1) ?? '')

describe('References', () => {
  it('numbers from the data and links both ways', async () => {
    render(
      <Wirework>
        <References sources={sources}>
          <Cite id="b" />
          <Cite id="a" />
        </References>
      </Wirework>,
    )
    const second = screen.getByRole('link', { name: 'Reference 2: Second' })
    expect(second.textContent).toBe('[2]')
    expect(target(second)?.textContent).toContain('C (2024). Second.')
    const back = await screen.findByRole('link', { name: 'Back to the text, reference 2, place 1' })
    expect(target(back)).toBe(second)
    expect(screen.getByRole('link', { name: 'First' }).getAttribute('href')).toBe(
      'https://example.com',
    )
  })

  it('previews the source on focus', async () => {
    render(
      <Wirework>
        <References sources={sources}>
          <Cite id="a" />
        </References>
      </Wirework>,
    )
    await userEvent.tab()
    await waitFor(() =>
      expect(document.querySelector('[data-ww-portal]')?.textContent).toContain('A, B (2025)'),
    )
  })

  it('says when a source is missing', () => {
    render(
      <References sources={sources}>
        <Cite id="zz" />
      </References>,
    )
    expect(screen.getByText(/missing reference/).textContent).toContain('zz')
  })
})
