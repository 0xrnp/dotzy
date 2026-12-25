import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { FootnoteRef, Footnotes } from '.'

it('takes any name for a note, also one that every object has', () => {
  render(
    <Footnotes items={[{ id: 'constructor', content: 'Measured' }]}>
      <FootnoteRef id="constructor" />
    </Footnotes>,
  )
  expect(screen.getByRole('link', { name: 'Footnote 1' }).getAttribute('href')).toBe(
    `#${screen.getByText('Measured').id}`,
  )
})
