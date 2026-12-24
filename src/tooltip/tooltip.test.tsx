import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Dialog } from '../dialog'
import { Wirework } from '../look/provider'
import { Menu } from '../menu'
import { Popover } from '../popover'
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

const hint = () => screen.queryByText('What you can do')
const tipped = (
  <Tooltip content="What you can do">
    <Button aria-label="Actions">…</Button>
  </Tooltip>
)

describe('Tooltip inside a popup trigger', () => {
  it('keeps hint, menu, ARIA, Escape and focus working on one button', async () => {
    const onSelect = vi.fn()
    render(
      <Wirework>
        <Menu trigger={tipped} items={[{ label: 'Restart', onSelect }]} />
      </Wirework>,
    )
    const button = screen.getByRole('button', { name: 'Actions' })
    expect(button.getAttribute('aria-haspopup')).toBe('menu')
    expect(button.getAttribute('aria-expanded')).toBe('false')

    await userEvent.tab()
    expect(document.activeElement).toBe(button)
    await screen.findByText('What you can do')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(hint()).toBeNull())

    await userEvent.keyboard('{Enter}')
    await screen.findByRole('menu')
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(hint()).toBeNull()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(button))

    await userEvent.keyboard('{Enter}')
    await screen.findByRole('menu')
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('shows on hover and gives way to the menu on click', async () => {
    render(
      <Wirework>
        <Menu
          trigger={
            <Tooltip content="What you can do" delay={0}>
              <Button aria-label="Actions">…</Button>
            </Tooltip>
          }
          items={[]}
        />
      </Wirework>,
    )
    const button = screen.getByRole('button', { name: 'Actions' })
    await userEvent.hover(button)
    await screen.findByText('What you can do')
    await userEvent.click(button)
    await screen.findByRole('menu')
    await waitFor(() => expect(hint()).toBeNull())
  })

  it.each([
    ['Dialog', <Dialog key="d" trigger={tipped} title="Settings" />],
    ['Popover', <Popover key="p" trigger={tipped} title="Settings" />],
  ])('opens a %s by keyboard and gets focus back', async (_, popup) => {
    render(<Wirework>{popup}</Wirework>)
    const button = screen.getByRole('button', { name: 'Actions' })
    await userEvent.tab()
    await userEvent.keyboard('{Enter}')
    await screen.findByRole('dialog', { name: 'Settings' })
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(button))
  })
})
