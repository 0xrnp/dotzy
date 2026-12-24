import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button, type ButtonTask } from '.'

function deferred() {
  let resolve = () => {}
  let reject = (_: unknown) => {}
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

describe('Button', () => {
  it('runs its task once, however often it is pressed', async () => {
    const work = deferred()
    const run = vi.fn(() => work.promise)
    render(
      <Button run={run} doneLabel="saved">
        save
      </Button>,
    )
    const button = screen.getByRole('button', { name: 'save' })
    await userEvent.dblClick(button)
    expect(run).toHaveBeenCalledTimes(1)
    expect(button.getAttribute('aria-busy')).toBe('true')

    work.resolve()
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('saved'))
    expect(button.getAttribute('aria-busy')).toBeNull()
  })

  it('reports a failure, says so, and can be pressed again', async () => {
    const error = new Error('no network')
    const run = vi.fn().mockRejectedValueOnce(error).mockResolvedValueOnce(undefined)
    const onRunError = vi.fn()
    render(
      <Button run={run} onRunError={onRunError} failedLabel="not saved" doneLabel="saved">
        save
      </Button>,
    )
    await userEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('not saved'))
    expect(onRunError).toHaveBeenCalledWith(error)
    await userEvent.click(screen.getByRole('button'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('saved'))
  })

  it('aborts its task when it is removed', async () => {
    let task: ButtonTask | undefined
    const { unmount } = render(
      <Button
        run={(t) => {
          task = t
          return new Promise(() => {})
        }}
      >
        save
      </Button>,
    )
    await userEvent.click(screen.getByRole('button'))
    expect(task?.signal.aborted).toBe(false)
    unmount()
    expect(task?.signal.aborted).toBe(true)
  })

  it('leaves the task alone when onClick prevents it', async () => {
    const run = vi.fn(async () => {})
    render(
      <Button run={run} onClick={(event) => event.preventDefault()}>
        save
      </Button>,
    )
    await userEvent.click(screen.getByRole('button'))
    expect(run).not.toHaveBeenCalled()
  })
})
