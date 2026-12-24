import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Callout } from '.'

describe('Callout', () => {
  it('is not announced unless asked', () => {
    render(<Callout signal="failed" title="Not saved" />)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('interrupts for failure and waits for the rest, with the state in words', () => {
    const { rerender } = render(<Callout announce signal="failed" title="Not saved" />)
    expect(screen.getByRole('alert').textContent).toBe('Failed: Not saved')
    rerender(<Callout announce signal="done" title="Saved" />)
    expect(screen.getByRole('status').textContent).toBe('Done: Saved')
  })

  it('can be dismissed', async () => {
    const onDismiss = vi.fn()
    render(<Callout title="Hello" onDismiss={onDismiss} />)
    await userEvent.click(screen.getByRole('button', { name: 'Dismiss' }))
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
