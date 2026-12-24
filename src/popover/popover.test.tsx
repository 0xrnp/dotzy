import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Wirework } from '../look/provider'
import { Popover } from '.'

const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

describe('Popover', () => {
  it('opens by keyboard into the theme, and Escape returns focus to the trigger', async () => {
    render(
      <Wirework>
        <Popover trigger={<Button>details</Button>} title="Details">
          body
        </Popover>
      </Wirework>,
    )
    const trigger = screen.getByRole('button', { name: 'details' })
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const popup = await screen.findByRole('dialog', { name: 'Details' })
    expect(popup.closest('[data-ww-portal]')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('follows a controlled open prop and reports requests to close', async () => {
    const onOpenChange = vi.fn()
    const view = (open: boolean) => (
      <Wirework>
        <Popover
          trigger={<Button>details</Button>}
          title="Details"
          open={open}
          onOpenChange={onOpenChange}
        />
      </Wirework>
    )
    const { rerender } = render(view(true))
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    expect(onOpenChange).toHaveBeenCalledWith(false, expect.anything())
    expect(screen.queryByRole('dialog')).not.toBeNull()
    rerender(view(false))
    await gone()
  })
})
