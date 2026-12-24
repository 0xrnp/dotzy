import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { type Step, Steps } from '.'

const items: Step[] = [
  { id: 'a', label: 'commit', state: 'done' },
  { id: 'b', label: 'build', state: 'running', note: '40 seconds' },
  { id: 'c', label: 'test', state: 'failed' },
  { id: 'd', label: 'push', state: 'waiting' },
  { id: 'e', label: 'live', state: 'skipped' },
]

describe('Steps', () => {
  it('is a named ordered list that says each state in text', () => {
    render(<Steps label="release" items={items} />)
    expect(screen.getByRole('list', { name: 'release' }).tagName).toBe('OL')
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'commit: done',
      'build: running40 seconds',
      'test: failed',
      'push: waiting',
      'live: skipped',
    ])
  })

  it('marks only the running step as current, and follows it', () => {
    const { rerender } = render(<Steps label="release" items={items} />)
    const current = () =>
      screen
        .getAllByRole('listitem')
        .filter((item) => item.getAttribute('aria-current') === 'step')
        .map((item) => item.textContent)
    expect(current()).toEqual(['build: running40 seconds'])
    rerender(<Steps label="release" items={items.map((s) => ({ ...s, state: 'done' }))} />)
    expect(current()).toEqual([])
  })

  it('takes other words for the states', () => {
    render(<Steps label="release" items={items.slice(0, 1)} stateLabels={{ done: 'passed' }} />)
    expect(screen.getByRole('listitem').textContent).toBe('commit: passed')
  })

  it('colours what runs and what is done', () => {
    render(<Steps label="release" items={items} color="good" style={{ margin: 3 }} />)
    const { style } = screen.getByRole('list', { name: 'release' })
    expect(style.getPropertyValue('--dw-steps-color')).toBe('var(--dw-good)')
    expect(style.margin).toBe('3px')
  })
})
