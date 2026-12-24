import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { HoldButton, type HoldButtonTask } from '.'

afterEach(() => {
  vi.useRealTimers()
})

function setup(props: Partial<Parameters<typeof HoldButton>[0]> = {}) {
  const onHeld = vi.fn()
  render(
    <HoldButton onHeld={onHeld} againLabel="Press again to delete" doneLabel="deleted" {...props}>
      delete
    </HoldButton>,
  )
  return { onHeld, button: screen.getByRole('button') }
}

const pass = (ms: number) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)))
const said = () => screen.getByRole('status').textContent

/** Sends an event as if it happened at `time`, in milliseconds. */
function send(target: Element, event: Event, time: number) {
  Object.defineProperty(event, 'timeStamp', { value: time })
  fireEvent(target, event)
}
const click = (target: Element, time: number) =>
  send(target, new MouseEvent('click', { bubbles: true, cancelable: true }), time)
const tap = (target: Element, time: number) => {
  for (const type of ['keydown', 'keyup']) {
    send(target, new KeyboardEvent(type, { key: 'Enter', bubbles: true, cancelable: true }), time)
  }
}

describe('HoldButton', () => {
  it('fires after the whole hold by pointer, once, and says so', async () => {
    vi.useFakeTimers()
    const { onHeld, button } = setup()
    fireEvent.pointerDown(button)
    await pass(999)
    expect(onHeld).not.toHaveBeenCalled()
    await pass(1)
    expect(onHeld).toHaveBeenCalledTimes(1)
    expect(said()).toBe('deleted')
    fireEvent.pointerUp(button)
    fireEvent.click(button, { detail: 1 })
    await pass(5000)
    expect(onHeld).toHaveBeenCalledTimes(1)
    expect(said()).toBe('')
  })

  it('takes the done label away even after focus has left', async () => {
    vi.useFakeTimers()
    const { button } = setup()
    fireEvent.pointerDown(button)
    await pass(1000)
    fireEvent.blur(button)
    await pass(2000)
    expect(said()).toBe('')
  })

  it('takes its time from the duration prop', async () => {
    vi.useFakeTimers()
    const { onHeld, button } = setup({ duration: 300 })
    fireEvent.pointerDown(button)
    await pass(300)
    expect(onHeld).toHaveBeenCalledTimes(1)
  })

  it('does nothing when let go, or left, before the end', async () => {
    vi.useFakeTimers()
    const { onHeld, button } = setup()
    fireEvent.pointerDown(button)
    await pass(900)
    fireEvent.pointerUp(button)
    fireEvent.click(button, { detail: 1 })
    fireEvent.pointerDown(button)
    fireEvent.pointerLeave(button)
    await pass(5000)
    expect(onHeld).not.toHaveBeenCalled()
    expect(said()).toBe('')
  })

  it('counts a hold that was long enough even when its timer is late', async () => {
    vi.useFakeTimers()
    const { onHeld, button } = setup()
    const at = (type: 'pointerdown' | 'pointerup', time: number) =>
      send(button, new PointerEvent(type, { bubbles: true, button: 0 }), time)
    at('pointerdown', 100)
    at('pointerup', 1100)
    await pass(0)
    expect(onHeld).toHaveBeenCalledTimes(1)
  })

  it.each([' ', 'Enter'])('works with %j held down', async (key) => {
    vi.useFakeTimers()
    const { onHeld, button } = setup()
    // `false` means the browser's own click was prevented.
    expect(fireEvent.keyDown(button, { key })).toBe(false)
    fireEvent.keyDown(button, { key, repeat: true })
    await pass(1000)
    expect(onHeld).toHaveBeenCalledTimes(1)
    fireEvent.keyUp(button, { key })
    await pass(2000)
    expect(onHeld).toHaveBeenCalledTimes(1)
  })

  it('asks once more after a plain click, and the second one confirms', async () => {
    const { onHeld, button } = setup()
    click(button, 100)
    expect(onHeld).not.toHaveBeenCalled()
    expect(said()).toBe('Press again to delete')
    expect(screen.getByRole('button', { name: 'Press again to delete' })).toBe(button)
    click(button, 700)
    expect(onHeld).toHaveBeenCalledTimes(1)
    await screen.findByText('deleted', { selector: '[role=status]' })
  })

  it.each([
    ['click', click],
    ['key press', tap],
  ])('asks after a short %s, and does not take a double press as the answer', (_, press) => {
    const { onHeld, button } = setup()
    press(button, 100)
    press(button, 250)
    expect(onHeld).not.toHaveBeenCalled()
    expect(said()).toBe('Press again to delete')
    press(button, 700)
    expect(onHeld).toHaveBeenCalledTimes(1)
  })

  it('stops asking when focus leaves', () => {
    const { onHeld, button } = setup()
    fireEvent.click(button)
    fireEvent.blur(button)
    expect(said()).toBe('')
    fireEvent.click(button)
    expect(onHeld).not.toHaveBeenCalled()
  })

  it('stays busy until a promise settles, reports failure, and aborts when removed', async () => {
    let reject = (_: unknown) => {}
    let task: HoldButtonTask | undefined
    const onRunError = vi.fn()
    const onHeld = vi.fn((t: HoldButtonTask) => {
      task = t
      return new Promise((_, no) => {
        reject = no
      })
    })
    const view = render(
      <HoldButton onHeld={onHeld} onRunError={onRunError} failedLabel="not deleted">
        delete
      </HoldButton>,
    )
    const button = screen.getByRole('button')
    click(button, 100)
    click(button, 700)
    expect(button.getAttribute('aria-busy')).toBe('true')
    click(button, 1400)
    expect(onHeld).toHaveBeenCalledTimes(1)
    const error = new Error('no')
    await act(async () => reject(error))
    expect(onRunError).toHaveBeenCalledWith(error)
    expect(said()).toBe('not deleted')

    click(button, 2000)
    click(button, 2600)
    view.unmount()
    expect(task?.signal.aborted).toBe(true)
  })

  it('does nothing when disabled', async () => {
    vi.useFakeTimers()
    const { onHeld, button } = setup({ disabled: true })
    fireEvent.pointerDown(button)
    fireEvent.keyDown(button, { key: 'Enter' })
    fireEvent.click(button)
    fireEvent.click(button)
    await pass(2000)
    expect(onHeld).not.toHaveBeenCalled()
  })
})
