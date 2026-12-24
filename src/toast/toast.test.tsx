import { act, fireEvent, render, screen, within } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { WireProps } from '../wire'
import { type ToastOptions, Toasts, useToast } from '.'

const wire = vi.hoisted(() => ({ last: {} as { value?: number; signal?: string } }))
vi.mock('../wire', () => ({
  Wire: ({ value, signal }: WireProps) => {
    Object.assign(wire.last, { value, signal })
    return null
  },
}))

function Show(options: ToastOptions) {
  const toast = useToast()
  return (
    <button type="button" onClick={() => toast(options)}>
      show
    </button>
  )
}

function OnMount({ handle }: { handle: { close: () => void } }) {
  const toast = useToast()
  useEffect(() => {
    handle.close = toast({ title: 'welcome', duration: 0 })
    return handle.close
  }, [toast, handle])
  return null
}

const wait = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

async function show(options: ToastOptions) {
  render(
    <Toasts>
      <Show {...options} />
    </Toasts>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'show' }))
  await wait(50)
}

const region = () => screen.getByRole('region', { name: 'Notifications' })
const title = (text: string) =>
  within(region()).queryByRole('heading', { name: text, hidden: true })

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('closes when its time is over, and drains the wire over that time', async () => {
    await show({ title: 'saved', duration: 4000 })
    await wait(950)
    expect(wire.last.value).toBeCloseTo(0.75, 1)
    await wait(2950)
    expect(title('saved')).not.toBeNull()
    await wait(100)
    expect(title('saved')).toBeNull()
  })

  it('stops the time and the wire together while pointed at', async () => {
    await show({ title: 'saved', duration: 4000 })
    await wait(950)
    fireEvent.mouseEnter(region())
    await wait(0)
    expect(wire.last.value).toBeCloseTo(0.75, 2)
    await wait(60_000)
    expect(title('saved')).not.toBeNull()
    expect(wire.last.value).toBeCloseTo(0.75, 2)
    fireEvent.mouseLeave(region())
    await wait(2900)
    expect(title('saved')).not.toBeNull()
    await wait(150)
    expect(title('saved')).toBeNull()
  })

  it('stops the time while it has keyboard focus or the window does not', async () => {
    await show({ title: 'saved', duration: 4000 })
    fireEvent.keyDown(window, { key: 'F6' })
    await wait(60_000)
    expect(document.activeElement).toBe(region())
    expect(title('saved')).not.toBeNull()
    act(() => (document.activeElement as HTMLElement).blur())
    fireEvent.blur(window)
    await wait(60_000)
    expect(title('saved')).not.toBeNull()
    fireEvent.focus(window)
    await wait(4000)
    expect(title('saved')).toBeNull()
  })

  it('keeps a failure until it is closed, and announces it assertively', async () => {
    await show({ title: 'deploy failed', signal: 'failed', duration: 1000 })
    await wait(600_000)
    expect(screen.getByRole('alert').textContent).toContain('deploy failed')
    expect(wire.last).toMatchObject({ signal: 'failed', value: undefined })
    fireEvent.click(screen.getByRole('button', { name: 'Close', hidden: true }))
    await wait(500)
    expect(screen.queryByText('deploy failed')).toBeNull()
  })

  it('announces other toasts politely and gives each a named close button', async () => {
    await show({ title: 'saved' })
    expect(region().getAttribute('aria-live')).toBe('polite')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
  })

  it('runs its action and closes', async () => {
    const onPress = vi.fn()
    await show({ title: 'deleted', action: { label: 'undo', onPress } })
    fireEvent.click(screen.getByRole('button', { name: 'undo', hidden: true }))
    await wait(500)
    expect(onPress).toHaveBeenCalledTimes(1)
    expect(title('deleted')).toBeNull()
  })

  it('does not count down a toast that is waiting behind the limit', async () => {
    render(
      <Toasts limit={1}>
        <Show title="first" duration={2000} />
      </Toasts>,
    )
    const button = screen.getByRole('button', { name: 'show' })
    fireEvent.click(button)
    await wait(1000)
    fireEvent.click(button)
    await wait(1500)
    expect(within(region()).getAllByText('first', { selector: 'h2' })).toHaveLength(2)
    await wait(600)
    expect(within(region()).getAllByText('first', { selector: 'h2' })).toHaveLength(1)
    await wait(1000)
    expect(title('first')).toBeNull()
  })

  it('shows a toast asked for on the first render, and closes it by its handle', async () => {
    const handle = { close: () => {} }
    render(
      <Toasts>
        <OnMount handle={handle} />
      </Toasts>,
    )
    await wait(60_000)
    expect(title('welcome')).not.toBeNull()
    act(() => handle.close())
    await wait(500)
    expect(title('welcome')).toBeNull()
  })
})
