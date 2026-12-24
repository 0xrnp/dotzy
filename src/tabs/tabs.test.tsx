import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Tabs } from '.'

const items = [
  { value: 'a', label: 'first', content: 'first panel' },
  { value: 'b', label: 'second', content: 'second panel' },
  { value: 'c', label: 'third', content: 'third panel', disabled: true },
]
const selected = () => screen.getByRole('tab', { selected: true }).textContent
const panel = () => document.querySelector('[role="tabpanel"]:not([inert], [hidden])')?.textContent
const tab = (name: string) => screen.getByRole('tab', { name })

describe('Tabs', () => {
  it('moves with the arrows and picks with Enter, uncontrolled', async () => {
    const change = vi.fn()
    render(<Tabs label="views" items={items} onValueChange={change} />)
    screen.getByRole('tablist', { name: 'views' })
    expect(selected()).toBe('first')

    await userEvent.tab()
    expect(document.activeElement).toBe(tab('first'))
    await userEvent.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(tab('second'))
    expect(selected()).toBe('first')
    await userEvent.keyboard('{Enter}')
    expect(selected()).toBe('second')
    expect(panel()).toBe('second panel')
    expect(change.mock.lastCall?.[0]).toBe('b')
  })

  it('follows its prop when controlled', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <Tabs label="views" items={items} value="a" onValueChange={change} />,
    )
    await userEvent.click(tab('second'))
    expect(change.mock.lastCall?.[0]).toBe('b')
    expect(selected()).toBe('first')
    rerender(<Tabs label="views" items={items} value="b" onValueChange={change} />)
    expect(panel()).toBe('second panel')
  })

  it('does not open a disabled tab', async () => {
    const change = vi.fn()
    render(<Tabs label="views" items={items} onValueChange={change} />)
    await userEvent.click(tab('third'))
    expect(change).not.toHaveBeenCalled()
    expect(selected()).toBe('first')
  })

  it('starts on the first tab that is not disabled, and recovers if its tab goes away', async () => {
    const [a, b, c] = items.map((item) => [item]) as [typeof items, typeof items, typeof items]
    const { rerender } = render(<Tabs label="views" items={[...c, ...a, ...b]} />)
    expect(selected()).toBe('first')
    await userEvent.click(tab('second'))
    rerender(<Tabs label="views" items={[...c, ...a]} />)
    expect(selected()).toBe('first')
  })
})
