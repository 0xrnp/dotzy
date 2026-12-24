import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Wirework } from '../look/provider'
import { Menubar, type MenubarMenu } from '.'

const item = (name: string) => screen.getByRole('menuitem', { name })
const focused = (name: string) => waitFor(() => expect(item(name)).toBe(document.activeElement))

function setup(menus: MenubarMenu[]) {
  render(
    <Wirework>
      <Menubar menus={menus} />
    </Wirework>,
  )
}

describe('Menubar', () => {
  it('is one Tab stop, with arrows along the bar and into a menu', async () => {
    const onSelect = vi.fn()
    setup([
      { label: 'File', items: [{ label: 'New', onSelect: () => {} }] },
      { label: 'Edit', items: [{ label: 'Undo', onSelect }] },
    ])
    expect(screen.getByRole('menubar', { name: 'Menu' })).toBeTruthy()
    await userEvent.tab()
    await focused('File')
    await userEvent.keyboard('{ArrowRight}')
    await focused('Edit')
    await userEvent.keyboard('{ArrowDown}')
    await focused('Undo')
    // Moving sideways opens the next menu with the menu itself focused, and down enters it.
    await userEvent.keyboard('{ArrowLeft}')
    await screen.findByRole('menuitem', { name: 'New' })
    await userEvent.keyboard('{ArrowDown}')
    await focused('New')
    await userEvent.keyboard('{ArrowRight}')
    await screen.findByRole('menuitem', { name: 'Undo' })
    await userEvent.keyboard('{ArrowDown}')
    await focused('Undo')
    await userEvent.keyboard('{Enter}')
    expect(onSelect).toHaveBeenCalledTimes(1)
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
    await focused('Edit')
    await userEvent.tab()
    expect(document.activeElement).toBe(document.body)
  })

  it('does not open a disabled menu, and says when one is empty', async () => {
    setup([
      { label: 'View', items: [] },
      { label: 'Admin', items: [], disabled: true },
    ])
    await userEvent.click(item('Admin'))
    expect(screen.queryByRole('menu')).toBeNull()
    await userEvent.click(item('View'))
    expect(await screen.findByRole('menuitem', { name: 'No actions' })).toBeTruthy()
  })
})
