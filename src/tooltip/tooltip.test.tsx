import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { Button } from '../button'
import { Wirework } from '../look/provider'
import { Tooltip } from '.'

describe('Tooltip', () => {
  it('shows on keyboard focus of a Button, inside the theme, and Escape hides it', async () => {
    render(
      <Wirework>
        <Tooltip content="Sends it to everyone">
          <Button>publish</Button>
        </Tooltip>
      </Wirework>,
    )
    expect(screen.queryByText('Sends it to everyone')).toBeNull()
    await userEvent.tab()
    const hint = await screen.findByText('Sends it to everyone')
    expect(hint.closest('[data-ww-portal]')).not.toBeNull()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByText('Sends it to everyone')).toBeNull())
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'publish' }))
  })

  it('shows on hover', async () => {
    render(
      <Wirework>
        <Tooltip content="hint" delay={0}>
          <Button>publish</Button>
        </Tooltip>
      </Wirework>,
    )
    await userEvent.hover(screen.getByRole('button'))
    await screen.findByText('hint')
  })
})
