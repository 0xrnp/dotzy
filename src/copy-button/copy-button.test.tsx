import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CopyButton } from '.'

const press = () => userEvent.click(screen.getByRole('button'))
const said = (text: string) =>
  waitFor(() => expect(screen.getByRole('status').textContent).toBe(text))
const refuse = () => {
  userEvent.setup()
  const error = new Error('not allowed')
  vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(error)
  vi.spyOn(navigator.clipboard, 'write').mockRejectedValue(error)
  return error
}
const text = () => screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Text to copy' })

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('CopyButton', () => {
  it('copies a text and says so', async () => {
    const copied = vi.fn()
    render(<CopyButton value="tide" onCopied={copied} />)
    await press()
    await said('Copied')
    expect(await navigator.clipboard.readText()).toBe('tide')
    expect(copied).toHaveBeenCalledWith('tide')
  })

  it('makes the text only when pressed, and asks for the clipboard within the press', async () => {
    userEvent.setup()
    let give = (_: string) => {}
    const made = vi.fn(() => new Promise<string>((resolve) => (give = resolve)))
    const write = vi.spyOn(navigator.clipboard, 'write')
    render(<CopyButton value={made} />)
    expect(made).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button'))
    expect(made).toHaveBeenCalledTimes(1)
    // Safari allows it only until this event is over.
    expect(write).toHaveBeenCalledTimes(1)
    give('low tide')
    await said('Copied')
    expect(await navigator.clipboard.readText()).toBe('low tide')
  })

  it('writes a promised text later where a browser has no other way', async () => {
    userEvent.setup()
    vi.stubGlobal('ClipboardItem', undefined)
    const write = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue()
    render(<CopyButton value={async () => 'low tide'} />)
    await press()
    await said('Copied')
    expect(write).toHaveBeenCalledWith('low tide')
  })

  it('shows the text selected when the browser refuses, and hears when it is copied by hand', async () => {
    const error = refuse()
    const failed = vi.fn()
    const copied = vi.fn()
    render(<CopyButton value="tide" onCopied={copied} onCopyError={failed} />)
    await press()
    const box = await text()
    await waitFor(() => expect(document.activeElement).toBe(box))
    expect([box.value, box.selectionStart, box.selectionEnd]).toEqual(['tide', 0, 4])
    expect(screen.getByRole('dialog', { name: /did not allow/ })).toBeTruthy()

    // A part of it is not the text.
    box.setSelectionRange(0, 2)
    fireEvent.copy(box)
    await new Promise((resolve) => setTimeout(resolve, 10))
    expect(copied).not.toHaveBeenCalled()

    await userEvent.keyboard('{Escape}')
    await said('Not copied')
    expect(failed).toHaveBeenCalledWith(error)
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button')))

    await press()
    fireEvent.focus(await text())
    fireEvent.copy(await text())
    await said('Copied')
    expect(copied).toHaveBeenCalledWith('tide')
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
  })

  it('says that a text could not be made, and shows none', async () => {
    const reported = vi.fn()
    vi.stubGlobal('reportError', reported)
    const error = new Error('not ready')
    const value = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce('report')
    render(<CopyButton value={value} />)
    await press()
    await said('Not copied')
    expect(reported).toHaveBeenCalledWith(error)
    expect(screen.queryByRole('textbox')).toBeNull()
    await press()
    await said('Copied')
  })

  it('cannot be pressed without a text', () => {
    render(<CopyButton value="" />)
    expect(screen.getByRole('button').hasAttribute('disabled')).toBe(true)
  })
})
