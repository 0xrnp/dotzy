import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Badge, Status } from '.'

describe('Status', () => {
  it('says the state in words and hides the wire', () => {
    const { container } = render(<Status signal="down">down</Status>)
    expect(screen.getByText('down')).toBeDefined()
    expect(container.querySelector('.dw-wire')?.getAttribute('aria-hidden')).toBe('true')
  })
})

describe('Badge', () => {
  it('keeps its words and takes other props', () => {
    render(
      <Badge tone="hot" title="since Monday">
        expired
      </Badge>,
    )
    expect(screen.getByTitle('since Monday').textContent).toBe('expired')
  })
})
