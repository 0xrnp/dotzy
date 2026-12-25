import { render } from '@testing-library/react'
import { StrictMode } from 'react'
import { describe, expect, it } from 'vitest'
import { Sentence } from '.'

const arriving = (root: Element) =>
  [...root.querySelectorAll('.dz-sentence-new')].map((word) => word.textContent)
const live = (root: Element) => root.querySelectorAll('[aria-live="polite"]')

describe('Sentence', () => {
  it('animates nothing on first render', () => {
    const { container } = render(<Sentence>buy stops.</Sentence>)
    expect(arriving(container)).toEqual([])
  })

  it('animates only the words that changed, one after another', () => {
    const { container, rerender } = render(
      <StrictMode>
        <Sentence>when orders-db fails, buy stops.</Sentence>
      </StrictMode>,
    )
    const stops = [...container.querySelectorAll('span')].find((s) => s.textContent === 'when')
    rerender(
      <StrictMode>
        <Sentence>when the mail server fails, buy stops.</Sentence>
      </StrictMode>,
    )
    expect(arriving(container)).toEqual(['the', 'mail', 'server'])
    expect(
      [...container.querySelectorAll<HTMLElement>('.dz-sentence-new')].map(
        (word) => word.style.animationDelay,
      ),
    ).toEqual(['0ms', '22ms', '44ms'])
    expect(stops?.isConnected).toBe(true)
  })

  it('gives screen readers the whole sentence once, in one polite region', () => {
    const { container, rerender } = render(<Sentence as="h2">buy works.</Sentence>)
    rerender(<Sentence as="h2">buy stops.</Sentence>)
    const regions = live(container)
    expect(regions).toHaveLength(1)
    expect(regions[0]?.textContent).toBe('buy stops.')
    expect(regions[0]?.getAttribute('aria-atomic')).toBe('true')
    expect(regions[0]?.closest('[aria-hidden]')).toBeNull()
    expect(container.querySelector('h2 > [aria-hidden]')?.textContent).toBe('buy stops.')
    expect(container.querySelector('[aria-hidden] [aria-live]')).toBeNull()
  })
})
