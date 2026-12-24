import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Command, type CommandItem } from '.'

const item = (label: string, more: Partial<CommandItem> = {}): CommandItem => ({
  id: label,
  label,
  onSelect: () => {},
  ...more,
})
const labels = () => screen.queryAllByRole('option').map((option) => option.textContent)
const dialog = () => screen.queryByRole('dialog', { name: 'Command menu' })

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Command', () => {
  it('filters by label and keyword, ignoring case and accents, best first', async () => {
    const items = [
      item('Open recent'),
      item('Reopen tab'),
      item('Café hours'),
      item('Change theme', { keywords: ['Dark'] }),
    ]
    render(<Command items={items} defaultOpen />)
    const input = await screen.findByRole('combobox', { name: 'Command menu' })
    await userEvent.type(input, 'OPEN')
    expect(labels()).toEqual(['Open recent', 'Reopen tab'])
    await userEvent.clear(input)
    await userEvent.type(input, 'cafe')
    expect(labels()).toEqual(['Café hours'])
    await userEvent.clear(input)
    await userEvent.type(input, 'dark')
    expect(labels()).toEqual(['Change theme'])
    expect(screen.getByText('1 result')).toBeTruthy()
    await userEvent.type(input, 'zzz')
    expect(labels()).toEqual([])
    expect(screen.getByText('No matching commands')).toBeTruthy()
  })

  it('runs by keyboard, closes without waiting, and gives focus back', async () => {
    const first = vi.fn()
    const second = vi.fn(() => new Promise(() => {}))
    const items = [
      item('Alpha', { onSelect: first }),
      item('Beta', { group: 'More', onSelect: second }),
    ]
    render(
      <>
        <button type="button">before</button>
        <Command items={items} hotkey="ctrl+k" />
      </>,
    )
    const before = screen.getByRole('button', { name: 'before' })
    before.focus()
    await userEvent.keyboard('{Control>}k{/Control}')
    const input = await screen.findByRole('combobox')
    await waitFor(() => expect(document.activeElement).toBe(input))
    await userEvent.keyboard('{ArrowDown}{Enter}')
    expect(second).toHaveBeenCalledTimes(1)
    expect(first).not.toHaveBeenCalled()
    await waitFor(() => expect(dialog()).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(before))
  })

  it('closes on Escape and starts with an empty query next time', async () => {
    const onOpenChange = vi.fn()
    render(<Command items={[item('Alpha')]} hotkey="ctrl+k" onOpenChange={onOpenChange} />)
    await userEvent.keyboard('{Control>}k{/Control}')
    await userEvent.type(await screen.findByRole('combobox'), 'al{Escape}')
    await waitFor(() => expect(dialog()).toBeNull())
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    await userEvent.keyboard('{Control>}k{/Control}')
    expect((await screen.findByRole<HTMLInputElement>('combobox')).value).toBe('')
  })

  it.each([
    ['Mac OS X', '{Meta>}k{/Meta}', '{Control>}k{/Control}'],
    ['Windows NT', '{Control>}k{/Control}', '{Meta>}k{/Meta}'],
  ])('reads mod for %s', async (agent, right, wrong) => {
    vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(agent)
    render(<Command items={[item('Alpha')]} hotkey="mod+k" />)
    await userEvent.keyboard(wrong)
    expect(dialog()).toBeNull()
    await userEvent.keyboard(right)
    expect(await screen.findByRole('dialog', { name: 'Command menu' })).toBeTruthy()
  })

  it('leaves the hotkey alone while another dialog is open, and removes it on unmount', async () => {
    const onOpenChange = vi.fn()
    const command = <Command items={[item('Alpha')]} hotkey="ctrl+k" onOpenChange={onOpenChange} />
    const { rerender, unmount } = render(
      <>
        <div role="dialog">something else</div>
        {command}
      </>,
    )
    await userEvent.keyboard('{Control>}k{/Control}')
    expect(onOpenChange).not.toHaveBeenCalled()
    rerender(command)
    unmount()
    await userEvent.keyboard('{Control>}k{/Control}')
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('does not run a disabled command', async () => {
    const run = vi.fn()
    render(<Command items={[item('Alpha', { disabled: true, onSelect: run })]} defaultOpen />)
    const input = await screen.findByRole('combobox')
    await waitFor(() => expect(document.activeElement).toBe(input))
    await userEvent.keyboard('{ArrowDown}{Enter}')
    await userEvent.click(screen.getByRole('option'))
    expect(run).not.toHaveBeenCalled()
  })

  it('handles 500 items', async () => {
    const items = Array.from({ length: 500 }, (_, i) => item(`Record ${i}`))
    render(<Command items={items} defaultOpen />)
    await userEvent.type(await screen.findByRole('combobox'), 'record 499')
    expect(labels()).toEqual(['Record 499'])
  })
})
