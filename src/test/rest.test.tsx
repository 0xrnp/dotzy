import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import {
  Cite,
  Combobox,
  Definition,
  Dotzy,
  FootnoteRef,
  Footnotes,
  References,
  SideNote,
  SourceMark,
  Sources,
} from '..'

const source = { id: 'a', title: 'On tides', authors: 'Ida Holm', year: 2024 }

it('passes other props on to what stands in the text', async () => {
  const onFocus = vi.fn()
  render(
    <Dotzy>
      <Combobox label="Harbour" options={[]} data-testid="combobox" onFocus={onFocus} />
      <SideNote data-testid="side-note">Low</SideNote>
      <Definition meaning="The highest water" id="spring" data-testid="term" onFocus={onFocus}>
        spring tide
      </Definition>
      <Footnotes items={[{ id: 'a', content: 'Measured' }]} data-testid="footnotes">
        <FootnoteRef id="a" className="mine" data-testid="footnote-ref" />
        <FootnoteRef id="lost" className="mine" data-testid="footnote-lost" />
      </Footnotes>
      <References sources={[source]} data-testid="references">
        <Cite id="a" className="mine" data-testid="cite" />
      </References>
      <Sources sources={[{ id: 'a', title: 'On tides', url: 'https://tides.example' }]}>
        <SourceMark id="a" className="mine" data-testid="source-mark" />
      </Sources>
    </Dotzy>,
  )
  expect(screen.getByTestId('combobox')).toBe(screen.getByRole('combobox', { name: 'Harbour' }))
  expect(screen.getByTestId('side-note').className).toBe('dz-aside')
  expect(screen.getByTestId('term').id).toBe('spring')
  for (const list of ['footnotes', 'references'])
    expect(screen.getByTestId(list).tagName).toBe('SECTION')
  for (const mark of ['footnote-ref', 'footnote-lost', 'cite', 'source-mark'])
    expect(screen.getByTestId(mark).className, mark).toMatch(/^dz-mark .*mine$/)
  await userEvent.tab()
  expect(onFocus).toHaveBeenCalledTimes(1)
  screen.getByTestId('term').focus()
  expect(onFocus).toHaveBeenCalledTimes(2)
})
