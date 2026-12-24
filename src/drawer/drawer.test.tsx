import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Button } from '../button'
import { Wirework } from '../look/provider'
import { Drawer, type DrawerProps } from '.'

const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

async function open(props: Partial<DrawerProps> = {}) {
  render(
    <Wirework>
      <Drawer trigger={<Button>filters</Button>} title="Filters" {...props} />
    </Wirework>,
  )
  const trigger = screen.getByRole('button', { name: 'filters' })
  trigger.focus()
  await userEvent.keyboard('{Enter}')
  const drawer = await screen.findByRole('dialog', { name: 'Filters' })
  return { trigger, drawer }
}

describe('Drawer', () => {
  it('opens in the theme from its side, and Escape returns focus', async () => {
    const onOpenChange = vi.fn()
    const { trigger, drawer } = await open({ side: 'left', onOpenChange })
    expect(drawer.closest('[data-ww-portal]')).not.toBeNull()
    expect(drawer.getAttribute('data-side')).toBe('left')
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(onOpenChange).toHaveBeenLastCalledWith(false, expect.anything())
  })

  it('closes from its close button and from its footer', async () => {
    const { trigger } = await open({
      footer: (close) => <Button onClick={close}>apply</Button>,
    })
    await userEvent.click(screen.getByRole('button', { name: 'apply' }))
    await gone()
    await userEvent.click(trigger)
    await userEvent.click(await screen.findByRole('button', { name: 'Close' }))
    await gone()
  })

  it('cannot be dismissed when told so', async () => {
    await open({ dismissible: false })
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
    await userEvent.keyboard('{Escape}')
    await userEvent.click(document.body)
    expect(screen.queryByRole('dialog')).not.toBeNull()
  })
})
