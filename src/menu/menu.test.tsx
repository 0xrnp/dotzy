import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Wirework } from '../look/provider'
import { Menu, type MenuItem } from '.'

const gone = () => waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
const focused = (name: RegExp) =>
  waitFor(() => expect(screen.getByRole('menuitem', { name })).toBe(document.activeElement))

function setup(items: readonly MenuItem[], props: { open?: boolean } = {}) {
  render(
    <Wirework>
      <Menu trigger={<Button>actions</Button>} items={items} {...props} />
    </Wirework>,
  )
  return screen.queryByRole('button', { name: 'actions' })
}

async function openByKeyboard(trigger: HTMLElement | null) {
  trigger?.focus()
  await userEvent.keyboard('{Enter}')
  await screen.findByRole('menu')
}

describe('Menu', () => {
  it('opens and chooses by keyboard, then returns focus to the trigger', async () => {
    const restart = vi.fn()
    const rename = vi.fn()
    const trigger = setup([
      { label: 'Restart', onSelect: restart, shortcut: 'R' },
      { separator: true },
      { label: 'Rename', onSelect: rename },
    ])
    await openByKeyboard(trigger)
    expect(screen.getByRole('menu').closest('[data-ww-portal]')).not.toBeNull()
    await focused(/Restart/)
    await userEvent.keyboard('{ArrowDown}')
    await focused(/Rename/)
    await userEvent.keyboard('{Enter}')
    expect(rename).toHaveBeenCalledTimes(1)
    expect(restart).not.toHaveBeenCalled()
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('does nothing for a disabled item, and Escape closes', async () => {
    const onSelect = vi.fn()
    const trigger = setup([{ label: 'Roll back', onSelect, disabled: true }])
    await openByKeyboard(trigger)
    const item = screen.getByRole('menuitem', { name: 'Roll back' })
    expect(item.getAttribute('aria-disabled')).toBe('true')
    await userEvent.keyboard('{Enter}')
    await userEvent.click(item)
    expect(onSelect).not.toHaveBeenCalled()
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('chooses from a submenu by keyboard', async () => {
    const onSelect = vi.fn()
    const trigger = setup([{ label: 'Move to', items: [{ label: 'Mumbai', onSelect }] }])
    await openByKeyboard(trigger)
    await focused(/Move to/)
    await userEvent.keyboard('{ArrowRight}')
    await focused(/Mumbai/)
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledTimes(1)
    await gone()
  })

  it('stays as its controlled open prop says, and says when it is empty', async () => {
    setup([], { open: true })
    await screen.findByRole('menuitem', { name: 'No actions' })
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).not.toBeNull()
  })
})
