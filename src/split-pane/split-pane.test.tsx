import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SplitPane, type SplitPaneProps } from '.'

const view = (props: Partial<SplitPaneProps> = {}) => (
  <SplitPane label="Resize the list" {...props}>
    <button type="button">in the list</button>
    <p>editor</p>
  </SplitPane>
)
const divider = () => screen.getByRole('separator', { name: 'Resize the list' })
const now = () => Number(divider().getAttribute('aria-valuenow'))
const press = (keys: string) => userEvent.keyboard(keys)

/** 1,000 pixels for the panes and 12 for the divider. */
const wide = (width = 1012) =>
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width)

afterEach(() => vi.restoreAllMocks())

describe('SplitPane', () => {
  it('has a divider that says where it is and what it controls', () => {
    render(view({ defaultSize: 30, min: 20, max: 80 }))
    expect(divider().getAttribute('aria-orientation')).toBe('vertical')
    expect(divider().getAttribute('aria-valuemin')).toBe('20')
    expect(divider().getAttribute('aria-valuemax')).toBe('80')
    expect(now()).toBe(30)
    const pane = document.getElementById(divider().getAttribute('aria-controls') ?? '')
    expect(pane?.textContent).toBe('in the list')
  })

  it('moves with the arrow keys along its direction, and stops at its limits', async () => {
    const onSizeChange = vi.fn()
    render(view({ defaultSize: 30, min: 20, max: 80, onSizeChange }))
    divider().focus()
    await press('{ArrowRight}')
    expect(now()).toBe(32)
    await press('{Shift>}{ArrowLeft}{/Shift}')
    expect(now()).toBe(22)
    await press('{ArrowUp}{ArrowDown}')
    expect(now()).toBe(22)
    await press('{ArrowLeft}{ArrowLeft}{Enter}')
    expect(now()).toBe(20)
    await press('{End}')
    expect(now()).toBe(80)
    await press('{Home}')
    expect(now()).toBe(20)
    expect(onSizeChange.mock.calls.flat()).toEqual([32, 22, 20, 80, 20])
  })

  it('uses the other two arrow keys when the panes are stacked', async () => {
    render(view({ direction: 'vertical' }))
    divider().focus()
    await press('{ArrowDown}{ArrowRight}')
    expect(now()).toBe(52)
    expect(divider().getAttribute('aria-orientation')).toBe('horizontal')
  })

  it('closes and opens with Enter, and takes what is closed out of reach', async () => {
    render(view({ defaultSize: 30, min: 20, collapsible: true }))
    divider().focus()
    await press('{Enter}')
    expect(now()).toBe(0)
    expect(screen.getByText('in the list').closest('[inert]')).toBeTruthy()
    await press('{Enter}')
    expect(now()).toBe(30)
    expect(screen.getByText('in the list').closest('[inert]')).toBeNull()
  })

  it('does what it is told when it is controlled', async () => {
    const onSizeChange = vi.fn()
    render(view({ size: 40, onSizeChange }))
    divider().focus()
    await press('{ArrowRight}')
    expect(onSizeChange).toHaveBeenCalledWith(42)
    expect(now()).toBe(40)
  })

  it('follows the pointer from where it was taken hold of, and closes near the edge', () => {
    wide()
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(100, 0, 1012, 400),
    )
    render(view({ defaultSize: 30, min: '200px', collapsible: true }))
    const capture = vi.fn()
    divider().setPointerCapture = capture
    fireEvent.pointerDown(divider(), { button: 0, pointerId: 7, clientX: 405 })
    expect(capture).toHaveBeenCalledWith(7)
    fireEvent.pointerMove(divider(), { clientX: 505 })
    expect(now()).toBe(40)
    fireEvent.pointerMove(divider(), { clientX: 250 })
    expect(now()).toBe(20)
    fireEvent.pointerMove(divider(), { clientX: 180 })
    expect(now()).toBe(0)
    fireEvent.lostPointerCapture(divider())
    fireEvent.pointerMove(divider(), { clientX: 800 })
    expect(now()).toBe(0)
  })

  it('keeps a limit in pixels when the window changes, and gives the size back after', () => {
    const width = wide()
    const observers: (() => void)[] = []
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(notify: () => void) {
          observers.push(notify)
        }
        observe() {}
        disconnect() {}
      },
    )
    const { rerender } = render(view({ defaultSize: 30, min: '200px' }))
    const resize = (to: number) => {
      width.mockReturnValue(to)
      for (const notify of observers) notify()
      rerender(view({ defaultSize: 30, min: '200px' }))
    }
    expect(now()).toBe(30)
    resize(412)
    expect(now()).toBe(50)
    resize(1012)
    expect(now()).toBe(30)
    vi.unstubAllGlobals()
  })
})
