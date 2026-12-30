import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import type { MenuEntry } from '../menu'
import { ContextMenu } from '.'

const gone = () => waitFor(() => expect(screen.queryByRole('menu')).toBeNull())

function setup(items: readonly MenuEntry[]) {
  render(
    <Dotzy>
      <ContextMenu items={items} aria-label="service">
        search
      </ContextMenu>
    </Dotzy>,
  )
  return screen.getByRole('group', { name: 'service' })
}

describe('ContextMenu', () => {
  it.each([
    ['Shift F10', '{Shift>}{F10}{/Shift}'],
    ['the context menu key', '{ContextMenu}'],
  ])('opens with %s, chooses by keyboard and returns focus', async (_, keys) => {
    const restart = vi.fn()
    const area = setup([
      { label: 'Restart', onSelect: restart },
      { label: 'Delete', onSelect: () => {}, danger: true },
    ])
    await userEvent.tab()
    expect(document.activeElement).toBe(area)
    await userEvent.keyboard(keys)
    expect((await screen.findByRole('menu')).closest('[data-dz-portal]')).not.toBeNull()
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Restart' })),
    )
    await userEvent.keyboard('{Enter}')
    expect(restart).toHaveBeenCalledTimes(1)
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(area))
  })

  it('opens on right click and closes with Escape', async () => {
    const area = setup([])
    area.focus()
    fireEvent.contextMenu(area)
    await screen.findByRole('menuitem', { name: 'No actions' })
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(area))
  })

  it('opens after a long touch', async () => {
    const area = setup([{ label: 'Restart', onSelect: () => {} }])
    fireEvent.touchStart(area, { touches: [{ clientX: 5, clientY: 5 }] })
    await screen.findByRole('menu', {}, { timeout: 2000 })
  })

  it('turns an item on by keyboard and stays open', async () => {
    const onCheckedChange = vi.fn()
    const area = setup([{ label: 'Keep logs', checked: false, onCheckedChange }])
    area.focus()
    await userEvent.keyboard('{Shift>}{F10}{/Shift}')
    const item = await screen.findByRole('menuitemcheckbox', { name: 'Keep logs' })
    await userEvent.keyboard('{ArrowDown}')
    await waitFor(() => expect(document.activeElement).toBe(item))
    await userEvent.keyboard('{Enter}')
    expect(onCheckedChange).toHaveBeenCalledExactlyOnceWith(true)
    expect(screen.queryByRole('menu')).not.toBeNull()
  })
})
