import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Slider } from '.'

const thumb = () => screen.getByRole('slider', { name: 'share' }) as HTMLInputElement

describe('Slider', () => {
  it('moves with the keyboard and says the formatted value, uncontrolled', async () => {
    render(<Slider label="share" defaultValue={50} step={5} format={(n) => `${n} percent`} />)
    expect(thumb().getAttribute('aria-valuetext')).toBe('50 percent')
    await userEvent.tab()
    expect(document.activeElement).toBe(thumb())
    await userEvent.keyboard('{ArrowRight}')
    expect(thumb().value).toBe('55')
    expect(thumb().getAttribute('aria-valuetext')).toBe('55 percent')
    screen.getByText('55 percent')
    await userEvent.keyboard('{End}')
    expect(thumb().value).toBe('100')
    await userEvent.keyboard('{Home}')
    expect(thumb().value).toBe('0')
  })

  it('takes Intl number options', () => {
    render(<Slider label="share" defaultValue={0.25} max={1} format={{ style: 'percent' }} />)
    screen.getByText('25%')
    expect(thumb().getAttribute('aria-valuetext')).toBe('25%')
  })

  it('follows its prop when controlled', async () => {
    const change = vi.fn()
    const { rerender } = render(<Slider label="share" value={10} onValueChange={change} />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')
    expect(change.mock.lastCall?.[0]).toBe(11)
    expect(thumb().value).toBe('10')
    rerender(<Slider label="share" value={70} onValueChange={change} />)
    expect(thumb().value).toBe('70')
  })

  it('survives a range with a single value', () => {
    render(<Slider label="share" min={5} max={5} />)
    expect(screen.getByRole('slider').getAttribute('aria-valuetext')).toBe('5')
  })

  it('cannot be focused or moved when disabled', async () => {
    const change = vi.fn()
    render(<Slider label="share" defaultValue={10} disabled onValueChange={change} />)
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')
    expect(thumb().disabled).toBe(true)
    expect(change).not.toHaveBeenCalled()
  })

  it('goes the way the page reads', async () => {
    render(
      <div style={{ direction: 'rtl' }}>
        <Slider label="share" defaultValue={20} />
      </div>,
    )
    await userEvent.tab()
    await userEvent.keyboard('{ArrowLeft}')
    expect(thumb().value).toBe('21')
    const wire = document.querySelector<HTMLElement>('.dw-slider-wire')
    expect(wire?.style.transform).toBe('scaleX(-1)')
  })
})
