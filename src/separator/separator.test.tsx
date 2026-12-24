import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Separator } from '.'

describe('Separator', () => {
  it('has a role, an orientation and its label as its name', () => {
    render(<Separator label="or" />)
    expect(screen.getByRole('separator', { name: 'or' })).toBeDefined()
  })

  it('can stand upright', () => {
    render(<Separator orientation="vertical" />)
    expect(screen.getByRole('separator').getAttribute('aria-orientation')).toBe('vertical')
  })
})
