import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Quote, Quotes } from '.'

describe('Quote', () => {
  it('links its source, and names the address when there is no other name', () => {
    const { rerender } = render(
      <Quote source="The handbook" href="/handbook">
        Write it down.
      </Quote>,
    )
    const words = screen.getByText('Write it down.')
    expect(words.closest('blockquote')?.getAttribute('cite')).toBe('/handbook')
    expect(screen.getByRole('link', { name: 'The handbook' }).getAttribute('href')).toBe(
      '/handbook',
    )
    rerender(<Quote href="/handbook">Write it down.</Quote>)
    expect(screen.getByRole('link', { name: '/handbook' })).toBeTruthy()
    rerender(<Quote source="A keeper">Write it down.</Quote>)
    expect(screen.queryByRole('link')).toBeNull()
  })
})

describe('Quotes', () => {
  it('says who, what they do, and where, with links that differ', () => {
    render(
      <Quotes
        aria-label="What people say"
        quotes={[
          { quote: 'Good.', name: 'Ana Vell', role: 'Pilot', href: '/a', where: 'a talk' },
          { quote: 'Fine.', name: 'Bo Tarn', href: '/b' },
          { quote: 'Yes.', name: 'Cy Orm' },
        ]}
      />,
    )
    const [first, , last] = within(
      screen.getByRole('list', { name: 'What people say' }),
    ).getAllByRole('listitem')
    expect(first?.textContent).toContain('Pilot')
    expect(screen.getByRole('link', { name: 'a talk (Ana Vell)' })).toBeTruthy()
    expect(screen.getByRole('link', { name: 'Where it was said (Bo Tarn)' })).toBeTruthy()
    expect(last?.querySelector('a')).toBeNull()
  })

  it('says when there are none', () => {
    render(<Quotes quotes={[]} />)
    expect(screen.getByText('Nobody has said anything yet')).toBeTruthy()
  })
})
