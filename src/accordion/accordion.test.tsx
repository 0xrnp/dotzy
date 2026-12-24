import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Accordion, type AccordionItem } from '.'

const items: AccordionItem[] = [
  { value: 'a', title: 'First', content: 'alpha' },
  { value: 'b', title: 'Second', content: 'beta' },
  { value: 'c', title: 'Third', content: 'gamma', disabled: true },
]
const button = (name: string) => screen.getByRole('button', { name })
const expanded = (name: string) => button(name).getAttribute('aria-expanded') === 'true'

describe('Accordion', () => {
  it('opens one at a time by keyboard, under headings', async () => {
    render(<Accordion items={items} />)
    expect(screen.getAllByRole('heading', { level: 3 })).toHaveLength(3)
    await userEvent.tab()
    expect(document.activeElement).toBe(button('First'))
    await userEvent.keyboard('{Enter}')
    expect(expanded('First')).toBe(true)
    await userEvent.tab()
    // The open panel holds nothing to focus, so the next stop is the next title.
    await userEvent.keyboard(' ')
    expect(expanded('Second')).toBe(true)
    expect(expanded('First')).toBe(false)
  })

  it('keeps several open with multiple, and ignores a disabled item', async () => {
    const onValueChange = vi.fn()
    render(<Accordion multiple items={items} onValueChange={onValueChange} />)
    await userEvent.click(button('First'))
    await userEvent.click(button('Second'))
    expect(expanded('First') && expanded('Second')).toBe(true)
    await userEvent.click(button('Third'))
    expect(expanded('Third')).toBe(false)
    expect(onValueChange).toHaveBeenLastCalledWith(['a', 'b'], expect.anything())
  })

  it('follows its controlled value', async () => {
    const onValueChange = vi.fn()
    const { rerender } = render(
      <Accordion items={items} value={['a']} onValueChange={onValueChange} />,
    )
    await userEvent.click(button('Second'))
    expect(onValueChange).toHaveBeenCalledWith(['b'], expect.anything())
    expect(expanded('First')).toBe(true)
    rerender(<Accordion items={items} value={['b']} onValueChange={onValueChange} />)
    expect(expanded('Second')).toBe(true)
  })

  it('keeps closed text findable by page search', () => {
    render(<Accordion items={items} headingLevel={2} />)
    const panel = screen.getByText('beta').parentElement
    expect(panel?.getAttribute('hidden')).toBe('until-found')
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3)
  })
})
