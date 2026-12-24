import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { ScrollArea } from '.'

describe('ScrollArea', () => {
  it('is a named region around its content', () => {
    render(<ScrollArea label="log">a line</ScrollArea>)
    expect(screen.getByRole('region', { name: 'log' }).textContent).toBe('a line')
  })
})
