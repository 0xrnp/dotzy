import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Wirework } from '../look/provider'
import { ConfirmDialog, type ConfirmDialogProps } from '.'

function deferred() {
  let resolve = () => {}
  let reject = (_: unknown) => {}
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

const gone = () => waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
const focused = (name: string) =>
  waitFor(() => expect(document.activeElement).toBe(screen.getByRole('button', { name })))

async function open(props: Partial<ConfirmDialogProps> = {}) {
  const onConfirm = vi.fn()
  render(
    <Wirework>
      <ConfirmDialog
        trigger={<Button>remove</Button>}
        title="Delete search?"
        confirmLabel="delete"
        cancelLabel="keep"
        onConfirm={onConfirm}
        {...props}
      />
    </Wirework>,
  )
  const trigger = screen.getByRole('button', { name: 'remove' })
  trigger.focus()
  await userEvent.keyboard('{Enter}')
  await screen.findByRole('alertdialog', { name: 'Delete search?' })
  return { onConfirm, trigger }
}

describe('ConfirmDialog', () => {
  it('starts on cancel when dangerous, and returns focus to the trigger', async () => {
    const { onConfirm, trigger } = await open({ danger: true })
    await focused('keep')
    await userEvent.keyboard('{Enter}')
    await gone()
    expect(onConfirm).not.toHaveBeenCalled()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('starts on confirm otherwise, and Escape returns focus', async () => {
    const { trigger } = await open()
    await focused('delete')
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('stays open while the work runs, then closes', async () => {
    const work = deferred()
    const onConfirm = vi.fn(() => work.promise)
    const { trigger } = await open({ onConfirm, busyLabel: 'deleting' })
    await userEvent.click(screen.getByRole('button', { name: 'delete' }))
    await screen.findByRole('button', { name: 'deleting' })
    await userEvent.keyboard('{Escape}')
    await userEvent.click(screen.getByRole('button', { name: 'keep' }))
    expect(screen.queryByRole('alertdialog')).not.toBeNull()
    await act(async () => work.resolve())
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('stays open and says so when the work fails, and can try again', async () => {
    const error = new Error('no network')
    const onConfirm = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined)
    const onConfirmError = vi.fn()
    await open({ onConfirm, onConfirmError, failedLabel: 'not deleted' })
    await userEvent.click(screen.getByRole('button', { name: 'delete' }))
    await screen.findByRole('button', { name: 'not deleted' })
    expect(screen.getByRole('status').textContent).toBe('not deleted')
    expect(onConfirmError).toHaveBeenCalledWith(error)
    await userEvent.click(screen.getByRole('button', { name: 'not deleted' }))
    await gone()
  })

  it('confirms through a hold button when asked to', async () => {
    const onConfirm = vi.fn()
    await open({ hold: true, danger: true, onConfirm, againLabel: 'press again to delete' })
    const button = screen.getByRole('button', { name: 'delete' })
    fireEvent.click(button)
    expect(onConfirm).not.toHaveBeenCalled()
    await new Promise((resolve) => setTimeout(resolve, 550))
    fireEvent.click(screen.getByRole('button', { name: 'press again to delete' }))
    await gone()
    expect(onConfirm).toHaveBeenCalledTimes(1)
  })
})
