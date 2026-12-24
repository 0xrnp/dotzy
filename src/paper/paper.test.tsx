import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { PaperBreakdown } from '.'

describe('PaperBreakdown', () => {
  it('says in text which words are the paper’s and which are the reader’s', () => {
    render(
      <PaperBreakdown
        paper={{ title: 'T', authors: ['A', 'B'], year: 2025 }}
        inOneSentence="short"
        claims={[{ claim: 'it is fast', evidence: 'a chart', confidence: 'weak', myNote: 'hmm' }]}
        doesNotShow={['scale']}
        wouldTry={['rerun']}
      />,
    )
    const item = within(screen.getAllByRole('listitem')[0] as HTMLElement)
    const said = item.getAllByRole('term').map((term) => term.textContent)
    expect(said).toEqual(['The paper claims', 'Its evidence', 'My confidence', 'My note'])
    expect(item.getAllByRole('definition').map((d) => d.textContent)).toEqual([
      'it is fast',
      'a chart',
      'weak',
      'hmm',
    ])
    for (const name of [
      'In one sentence (my summary)',
      'What it does not show (my reading)',
      'What I would try',
    ])
      expect(screen.getByRole('heading', { name })).toBeDefined()
    expect(screen.getByText('A, B · 2025')).toBeDefined()
  })

  it('takes other words, and says when there is nothing yet', () => {
    render(<PaperBreakdown paper={{ title: 'T' }} claims={[]} labels={{ empty: 'unread' }} />)
    expect(screen.getByText('unread')).toBeDefined()
    expect(screen.queryByRole('heading', { name: 'What I would try' })).toBeNull()
  })
})
