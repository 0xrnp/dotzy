import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Dock, type DockItem } from '.'

const itemsWith = (onPress: (id: string) => void): DockItem[] => [
  {
    id: 'letters',
    label: 'Letters',
    icon: 'L',
    badge: 3,
    open: true,
    onPress: () => onPress('letters'),
  },
  { id: 'notes', label: 'Notes', icon: 'N', busy: true, onPress: () => onPress('notes') },
  { id: 'map', label: 'Map', icon: 'M', onPress: () => onPress('map') },
]

/** The test browser lays nothing out: three buttons of 50, side by side. */
function layOut() {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const at = [...document.querySelectorAll('.dz-dock-item')].indexOf(this)
    return at < 0 ? new DOMRect(0, 0, 150, 60) : new DOMRect(at * 50, 0, 50, 60)
  })
}
afterEach(() => {
  vi.restoreAllMocks()
})

const finger = (
  type: 'pointerDown' | 'pointerMove' | 'pointerUp' | 'pointerCancel',
  x: number,
  y = 30,
) =>
  fireEvent[type](screen.getByRole('button', { name: /Letters/ }), {
    pointerType: 'touch',
    isPrimary: true,
    clientX: x,
    clientY: y,
  })

describe('Dock', () => {
  it('names each with its number and its state', () => {
    render(<Dock label="Rooms" items={itemsWith(() => {})} />)
    expect(screen.getByRole('toolbar', { name: 'Rooms' })).toBeTruthy()
    expect(screen.getAllByRole('button').map(({ textContent }) => textContent)).toEqual([
      'LLetters 3 open',
      'NNotes opening',
      'MMap',
    ])
  })

  it('is one stop for Tab, with arrows, Home and End inside', async () => {
    const press = vi.fn()
    render(<Dock label="Rooms" items={itemsWith(press)} />)
    await userEvent.tab()
    expect(document.activeElement?.textContent).toContain('Letters')
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement?.textContent).toContain('Notes')
    await userEvent.keyboard('{End}{Enter}')
    expect(press).toHaveBeenCalledWith('map')
    await userEvent.keyboard('{Home}')
    expect(document.activeElement?.textContent).toContain('Letters')
  })

  it('presses the one that a sliding finger lets go of', () => {
    layOut()
    const press = vi.fn()
    render(<Dock label="Rooms" items={itemsWith(press)} />)
    finger('pointerDown', 10)
    finger('pointerMove', 120)
    finger('pointerUp', 120)
    expect(press.mock.calls).toEqual([['map']])
  })

  it('presses nothing for a finger that leaves, or that scrolls the page', () => {
    layOut()
    const press = vi.fn()
    render(<Dock label="Rooms" items={itemsWith(press)} />)
    finger('pointerDown', 10)
    finger('pointerMove', 120)
    finger('pointerUp', 120, 400)
    finger('pointerDown', 10)
    finger('pointerCancel', 10)
    finger('pointerUp', 120)
    expect(press).not.toHaveBeenCalled()
  })

  it('leads somewhere with a link, and says which one is shown', () => {
    render(
      <Dock
        label="Rooms"
        items={[
          { id: 'a', label: 'Work', icon: 'W', href: '/work', open: true },
          { id: 'a', label: 'Writing', icon: 'T', href: '/writing' },
          { id: 'b', label: 'Shop', icon: 'S', href: '/shop', disabled: true },
        ]}
        renderLink={(props) => <a data-router="" {...props} />}
      />,
    )
    const [first, second] = screen.getAllByRole('link')
    expect(first?.getAttribute('aria-current')).toBe('page')
    expect(second?.hasAttribute('data-router')).toBe(true)
    expect(screen.getAllByRole('link')).toHaveLength(2)
    expect(screen.getByRole('button').getAttribute('aria-disabled')).toBe('true')
  })

  it('lives without anything in it', () => {
    render(<Dock label="Rooms" items={[]} magnify={Number.NaN} />)
    act(() => {
      fireEvent.pointerMove(screen.getByRole('toolbar'), { pointerType: 'mouse', clientX: 4 })
    })
    expect(screen.queryByRole('button')).toBeNull()
  })
})
