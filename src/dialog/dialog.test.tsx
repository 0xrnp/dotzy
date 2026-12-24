import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Wirework } from '../look/provider'
import { Dialog } from '.'

const open = () => userEvent.click(screen.getByRole('button', { name: 'open' }))
const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

function Controlled() {
  const [shown, setShown] = useState(false)
  return (
    <Wirework>
      <button type="button" onClick={() => setShown(true)}>
        open
      </button>
      <output>{String(shown)}</output>
      <Dialog title="Held" open={shown} onOpenChange={setShown} />
    </Wirework>
  )
}

describe('Dialog', () => {
  it('opens in the page body when there is no provider', async () => {
    render(<Dialog trigger={<Button>open</Button>} title="No provider" />)
    await userEvent.click(screen.getByRole('button', { name: 'open' }))
    expect(await screen.findByRole('dialog', { name: 'No provider' })).toBeTruthy()
  })

  it('moves focus in, keeps it in, and returns it to a Button trigger on Escape', async () => {
    render(
      <Wirework>
        <Dialog
          trigger={<Button run={async () => {}}>open</Button>}
          title="Sure?"
          description="It cannot be undone."
          footer={<Button>yes</Button>}
        />
      </Wirework>,
    )
    const trigger = screen.getByRole('button', { name: 'open' })
    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const dialog = await screen.findByRole('dialog', { name: 'Sure?' })
    expect(dialog.closest('[data-ww-portal]')).not.toBeNull()
    await waitFor(() => expect(document.activeElement?.textContent).toBe('yes'))
    for (let i = 0; i < 3; i++) {
      await userEvent.tab()
      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true))
    }
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
  })

  it('stays open on Escape and outside presses when it is not dismissible', async () => {
    const onOpenChange = vi.fn()
    render(
      <Wirework>
        <Dialog
          trigger={<Button>open</Button>}
          title="Sure?"
          dismissible={false}
          onOpenChange={onOpenChange}
          footer={(close) => <Button onClick={close}>accept</Button>}
        />
      </Wirework>,
    )
    await open()
    await screen.findByRole('dialog')
    await userEvent.keyboard('{Escape}')
    await userEvent.click(document.body)
    expect(screen.queryByRole('dialog')).not.toBeNull()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    expect(onOpenChange).toHaveBeenCalledTimes(1)

    await userEvent.click(screen.getByRole('button', { name: 'accept' }))
    await gone()
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
  })

  it('closes after a Button task succeeds and stays open when it fails', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValueOnce(undefined)
    render(
      <Wirework>
        <Dialog
          trigger={<Button>open</Button>}
          title="Save?"
          footer={(close) => (
            <Button
              failedLabel="not saved"
              onRunError={() => {}}
              run={async () => {
                await save()
                close()
              }}
            >
              save
            </Button>
          )}
        />
      </Wirework>,
    )
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'save' }))
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('not saved'))
    expect(screen.queryByRole('dialog')).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'not saved' }))
    await gone()
  })

  it('follows a controlled open prop', async () => {
    render(<Controlled />)
    await open()
    await userEvent.click(await screen.findByRole('button', { name: 'Close' }))
    await gone()
    expect(screen.getByRole('status').textContent).toBe('false')
  })
})
