import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { BeforeAfter } from '.'

const edge = () => screen.getByRole('slider', { name: 'Edge between before and after' })
const at = () => edge().getAttribute('aria-valuenow')

describe('BeforeAfter', () => {
  it('is a range input that the keyboard moves, in steps you can see', async () => {
    const change = vi.fn()
    render(<BeforeAfter before="old" after="new" onValueChange={change} />)
    expect(edge().getAttribute('type')).toBe('range')
    await userEvent.tab()
    expect(document.activeElement).toBe(edge())
    await userEvent.keyboard('{ArrowRight}')
    expect(at()).toBe('52')
    expect(edge().getAttribute('aria-valuetext')).toBe('52% Before')
    await userEvent.keyboard('{Shift>}{ArrowLeft}{/Shift}')
    expect(at()).toBe('42')
    await userEvent.keyboard('{End}{ArrowRight}')
    expect(at()).toBe('100')
    await userEvent.keyboard('{Home}{ArrowLeft}')
    expect(at()).toBe('0')
    expect(change).toHaveBeenCalledWith(52)
  })

  it('follows its prop when controlled', async () => {
    const change = vi.fn()
    render(<BeforeAfter before="old" after="new" value={30} onValueChange={change} />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')
    expect(change).toHaveBeenCalledWith(32)
    expect(at()).toBe('30')
  })

  it('has both, with their names, in HTML made on a server', () => {
    const html = renderToStaticMarkup(
      <BeforeAfter before="old" after="new" beforeLabel="1962" afterLabel="Today" />,
    )
    for (const text of ['old', 'new', '1962', 'Today']) expect(html).toContain(text)
  })
})
