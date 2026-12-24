import { createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { PromptInput } from '.'

const box = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Message' })

describe('PromptInput', () => {
  it('sends with Enter, adds a line with Shift and Enter, and empties', async () => {
    const onSubmit = vi.fn()
    render(<PromptInput label="Message" onSubmit={onSubmit} />)
    await userEvent.type(box(), 'one{Shift>}{Enter}{/Shift}two')
    expect(onSubmit).not.toHaveBeenCalled()
    await userEvent.keyboard('{Enter}')
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith('one\ntwo')
    await waitFor(() => expect(box().value).toBe(''))
    expect(document.activeElement).toBe(box())
  })

  it('does not send while text is being composed', async () => {
    const onSubmit = vi.fn()
    render(<PromptInput label="Message" onSubmit={onSubmit} defaultValue="にほん" />)
    fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
    // Safari ends composing first and leaves only this code.
    fireEvent.keyDown(box(), { key: 'Enter', keyCode: 229 })
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.keyDown(box(), { key: 'Enter', keyCode: 13 })
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('keeps the draft and says so when sending fails', async () => {
    const error = new Error('offline')
    const onSubmitError = vi.fn()
    const onSubmit = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined)
    render(<PromptInput label="Message" onSubmit={onSubmit} onSubmitError={onSubmitError} />)
    await userEvent.type(box(), 'a long thought{Enter}')
    await waitFor(() => expect(screen.getByRole('status').textContent).toContain('Not sent'))
    expect(box().value).toBe('a long thought')
    expect(onSubmitError).toHaveBeenCalledWith(error)

    await userEvent.click(screen.getByRole('button', { name: 'Send' }))
    await waitFor(() => expect(box().value).toBe(''))
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('sends once, however fast it is pressed, and holds the text until it is accepted', async () => {
    let accept = () => {}
    const onSubmit = vi.fn(() => new Promise<void>((resolve) => (accept = resolve)))
    render(<PromptInput label="Message" onSubmit={onSubmit} defaultValue="hello" />)
    fireEvent.keyDown(box(), { key: 'Enter' })
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledTimes(1)
    expect(box().value).toBe('hello')
    expect(box().readOnly).toBe(true)
    accept()
    await waitFor(() => expect(box().value).toBe(''))
  })

  it('counts as sent once streaming starts, and a later failure is not about the draft', async () => {
    let fail = (_: unknown) => {}
    const onSubmit = () => new Promise<void>((_, reject) => (fail = reject))
    const onSubmitError = vi.fn()
    const view = (state: 'idle' | 'streaming') => (
      <PromptInput
        label="Message"
        onSubmit={onSubmit}
        onSubmitError={onSubmitError}
        onStop={() => {}}
        state={state}
      />
    )
    const { rerender } = render(view('idle'))
    await userEvent.type(box(), 'hello{Enter}')
    rerender(view('streaming'))
    expect(box().value).toBe('')
    fail(new Error('cut off'))
    await waitFor(() => expect(onSubmitError).toHaveBeenCalled())
    expect(screen.getByRole('status').textContent).toBe('')
  })

  it('turns send into stop while streaming, and Enter does nothing then', async () => {
    const onStop = vi.fn()
    const onSubmit = vi.fn()
    render(
      <PromptInput
        label="Message"
        onSubmit={onSubmit}
        onStop={onStop}
        state="streaming"
        defaultValue="next"
      />,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }))
    expect(onStop).toHaveBeenCalledTimes(1)
    await userEvent.type(box(), '{Enter}')
    expect(onSubmit).not.toHaveBeenCalled()
    expect(box().value).toBe('next')
  })

  it('takes a text that is too long, says by how much, and does not send it', async () => {
    const onSubmit = vi.fn()
    render(<PromptInput label="Message" onSubmit={onSubmit} maxLength={5} />)
    await userEvent.type(box(), 'too long{Enter}')
    expect(box().value).toBe('too long')
    expect(box().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('3 over the limit')).toBeTruthy()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('passes on files that are pasted or dropped, but leaves pasted text alone', () => {
    const onAttach = vi.fn()
    render(<PromptInput label="Message" onSubmit={() => {}} onAttach={onAttach} />)
    const file = new File(['x'], 'log.txt')
    fireEvent.paste(box(), { clipboardData: { files: [file], types: ['Files'] } })
    expect(onAttach).toHaveBeenLastCalledWith([file])
    fireEvent.paste(box(), { clipboardData: { files: [file], types: ['text/plain', 'Files'] } })
    expect(onAttach).toHaveBeenCalledTimes(1)

    const drop = createEvent.drop(box())
    Object.assign(drop, { dataTransfer: { files: [file], types: ['Files'] } })
    fireEvent(box(), drop)
    expect(drop.defaultPrevented).toBe(true)
    expect(onAttach).toHaveBeenCalledTimes(2)
  })

  it('waits for uploads, and sends files without a text', async () => {
    const onSubmit = vi.fn()
    const onRemove = vi.fn()
    const view = (state: 'uploading' | 'done') => (
      <PromptInput
        label="Message"
        onSubmit={onSubmit}
        attachments={[{ id: 'a', name: 'log.txt', state }]}
        onRemoveAttachment={onRemove}
      />
    )
    const { rerender } = render(view('uploading'))
    expect(screen.getByRole('listitem').textContent).toContain('uploading')
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSubmit).not.toHaveBeenCalled()
    rerender(view('done'))
    fireEvent.keyDown(box(), { key: 'Enter' })
    expect(onSubmit).toHaveBeenCalledWith('')
    await userEvent.click(screen.getByRole('button', { name: 'Remove log.txt' }))
    expect(onRemove).toHaveBeenCalledWith('a')
  })
})
