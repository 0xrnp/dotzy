import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Empty } from '.'

describe('Empty', () => {
  it('has a heading and says when it connects', () => {
    const { rerender } = render(<Empty title="Page not found" headingLevel={1} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Page not found' })).toBeDefined()
    expect(screen.getByRole('status').textContent).toBe('')
    rerender(<Empty title="Page not found" headingLevel={1} connected />)
    expect(screen.getByRole('status').textContent).toBe('Connected')
  })
})
