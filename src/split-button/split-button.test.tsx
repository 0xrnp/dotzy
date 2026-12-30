import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SplitButton } from '.'

function deferred() {
  let resolve = () => {}
  let reject = (_: unknown) => {}
  const promise = new Promise<void>((yes, no) => {
    resolve = yes
    reject = no
  })
  return { promise, resolve, reject }
}

const group = () => screen.getByRole('group', { name: 'Merge the changes' })
const main = (name: string) => within(group()).getByRole('button', { name })
const more = () => screen.getByRole('button', { name: 'Other ways, Merge the changes' })
const pick = async (name: string) => {
  await userEvent.click(more())
  await userEvent.click(await screen.findByRole('menuitem', { name }))
}

describe('SplitButton', () => {
  it('does the first thing on the button, and both parts wait for it', async () => {
    const work = deferred()
    const run = vi.fn(() => work.promise)
    render(
      <SplitButton
        label="Merge the changes"
        actions={[
          { value: 'merge', label: 'merge', run, busyLabel: 'merging', doneLabel: 'merged' },
          { value: 'squash', label: 'squash', run },
        ]}
      />,
    )
    await userEvent.click(main('merge'))
    expect(main('merging').getAttribute('aria-busy')).toBe('true')
    expect(more().getAttribute('aria-disabled')).toBe('true')
    await userEvent.click(more())
    more().focus()
    await userEvent.keyboard('{Enter}{ArrowDown}')
    expect(screen.queryByRole('menu')).toBeNull()
    work.resolve()
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('merged'))
    expect(more().getAttribute('aria-disabled')).toBeNull()
    expect(run).toHaveBeenCalledTimes(1)
  })

  it('runs a choice from the menu at once, in its own words, and tries that one again', async () => {
    const merge = vi.fn(async () => {})
    const squash = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce(undefined)
    const onRunError = vi.fn()
    render(
      <SplitButton
        label="Merge the changes"
        onRunError={onRunError}
        actions={[
          { value: 'merge', label: 'merge', run: merge },
          {
            value: 'squash',
            label: 'squash',
            run: squash,
            doneLabel: 'squashed',
            failedLabel: 'not squashed',
          },
        ]}
      />,
    )
    await pick('squash')
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('not squashed'))
    expect(onRunError).toHaveBeenCalledWith(expect.any(Error), 'squash')
    await waitFor(() => expect(document.activeElement).toBe(main('not squashed')))
    // What was on the button is still to be had.
    await userEvent.click(more())
    expect(await screen.findByRole('menuitem', { name: 'merge' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(more()))

    await userEvent.click(main('not squashed'))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('squashed'))
    expect(squash).toHaveBeenCalledTimes(2)
    expect(merge).not.toHaveBeenCalled()
    await waitFor(() => expect(main('merge')).toBeTruthy(), { timeout: 3000 })
    await userEvent.click(main('merge'))
    expect(merge).toHaveBeenCalledTimes(1)
  })

  it('can keep the choice on the button instead, to be pressed there', async () => {
    const merge = vi.fn().mockRejectedValue(new Error('no'))
    const squash = vi.fn(async () => {})
    const change = vi.fn()
    render(
      <SplitButton
        label="Merge the changes"
        pick="keep"
        onValueChange={change}
        onRunError={() => {}}
        actions={[
          { value: 'merge', label: 'merge', run: merge, failedLabel: 'not merged' },
          { value: 'squash', label: 'squash', run: squash },
        ]}
      />,
    )
    await userEvent.click(main('merge'))
    await waitFor(() => expect(main('not merged')).toBeTruthy())
    await pick('squash')
    expect(squash).not.toHaveBeenCalled()
    expect(change).toHaveBeenCalledWith('squash')
    // The failure was that of the other one.
    await waitFor(() => expect(document.activeElement).toBe(main('squash')))
    await userEvent.keyboard('{Enter}')
    expect(squash).toHaveBeenCalledTimes(1)
  })

  it('shows what the page says, whatever is chosen', async () => {
    const actions = [
      { value: 'merge', label: 'merge' },
      { value: 'squash', label: 'squash' },
    ]
    const { rerender } = render(
      <SplitButton label="Merge the changes" pick="keep" value="merge" actions={actions} />,
    )
    await pick('squash')
    expect(main('merge')).toBeTruthy()
    rerender(<SplitButton label="Merge the changes" value="squash" actions={actions} />)
    expect(main('squash')).toBeTruthy()
    rerender(<SplitButton label="Merge the changes" value="gone" actions={actions} />)
    expect(main('merge')).toBeTruthy()
  })

  it('runs a choice while the action on the button is not allowed', async () => {
    const squash = vi.fn(async () => {})
    const later = vi.fn()
    render(
      <SplitButton
        label="Merge the changes"
        actions={[
          { value: 'merge', label: 'merge', run: squash, disabled: true },
          { value: 'squash', label: 'squash', run: squash },
          { value: 'later', label: 'later', onSelect: later },
        ]}
      />,
    )
    expect(main('merge').hasAttribute('disabled')).toBe(true)
    await pick('later')
    expect(later).toHaveBeenCalledTimes(1)
    await pick('squash')
    expect(squash).toHaveBeenCalledTimes(1)
  })

  it('has no menu when there is only one way, and nothing at all without any', () => {
    const { container, rerender } = render(
      <SplitButton label="Merge the changes" actions={[{ value: 'merge', label: 'merge' }]} />,
    )
    expect(screen.getAllByRole('button')).toHaveLength(1)
    rerender(<SplitButton label="Merge the changes" actions={[]} />)
    expect(container.childElementCount).toBe(0)
  })
})

it('leaves the focus on the arrow when the first thing cannot be done', async () => {
  render(
    <SplitButton
      label="Merge the changes"
      actions={[
        { value: 'merge', label: 'Merge', onSelect: () => {}, disabled: true },
        { value: 'close', label: 'Close', onSelect: () => {} },
      ]}
    />,
  )
  await pick('Close')
  await waitFor(() => expect(document.activeElement).toBe(more()))
})
