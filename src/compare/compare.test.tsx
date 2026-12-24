import { render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Compare } from '.'

const options = [
  { id: 'a', name: 'Alpha' },
  { id: 'b', name: 'Beta' },
]

describe('Compare', () => {
  it('answers in words, names the pick, and says what is not known', () => {
    render(
      <Compare
        label="Stores"
        options={options}
        pick="b"
        rows={[{ id: 'r', label: 'Safe', values: { a: { answer: 'partly', text: 'mostly' } } }]}
        verdict="Beta."
      />,
    )
    const table = within(screen.getByRole('table', { name: 'Stores' }))
    expect(table.getByRole('rowheader', { name: 'Safe' })).toBeDefined()
    expect(table.getByRole('columnheader', { name: /Beta.*my pick/ })).toBeDefined()
    const [a, b] = table.getAllByRole('cell')
    expect(a?.textContent).toContain('Partly')
    expect(a?.textContent).toContain('mostly')
    expect(b?.textContent).toBe('Not known')
    expect(screen.getByText('Verdict:')).toBeDefined()
    // The narrow form carries the option name with each answer.
    expect(screen.getAllByRole('definition')[0]?.textContent).toMatch(/^Alpha: /)
  })

  it('says when there is nothing to compare', () => {
    render(<Compare label="x" options={[]} rows={[]} />)
    expect(screen.getByText('Nothing to compare yet')).toBeDefined()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
