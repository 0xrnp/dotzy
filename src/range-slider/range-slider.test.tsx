import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { descriptionOf } from '../test/description'
import { type Range, RangeSlider } from '.'

const lower = () => screen.getByRole('slider', { name: 'price from' }) as HTMLInputElement
const upper = () => screen.getByRole('slider', { name: 'price to' }) as HTMLInputElement
const values = () => [Number(lower().value), Number(upper().value)]

function Page({ onInput }: { onInput: () => void }) {
  const [range, setRange] = useState<Range>([1, 2])
  return (
    <form onInput={onInput}>
      <RangeSlider label="price" value={range} onValueChange={setRange} />
      <button type="button" onClick={() => setRange([3, 4])}>
        change
      </button>
    </form>
  )
}

describe('RangeSlider', () => {
  it('moves both ends with the keyboard, and they stop at each other', async () => {
    const change = vi.fn()
    render(<RangeSlider label="price" defaultValue={[20, 22]} onValueChange={change} />)
    screen.getByText('20 to 22')
    await userEvent.tab()
    expect(document.activeElement).toBe(lower())
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(values()).toEqual([22, 22])
    expect(change.mock.lastCall).toEqual([[22, 22]])
    await userEvent.tab()
    expect(document.activeElement).toBe(upper())
    await userEvent.keyboard('{End}')
    expect(values()).toEqual([22, 100])
    screen.getByText('22 to 100')
  })

  it('writes the ends as it is told, on screen and for assistive technology', () => {
    render(
      <RangeSlider
        label="price"
        defaultValue={[8, 12]}
        format={(n) => `${n}:00`}
        valueText={(from, to) => `between ${from} and ${to}`}
      />,
    )
    screen.getByText('between 8:00 and 12:00')
    expect(lower().getAttribute('aria-valuetext')).toBe('8:00')
    expect(upper().getAttribute('aria-valuetext')).toBe('12:00')
  })

  it('stays where the page keeps it', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <RangeSlider label="price" value={[10, 20]} onValueChange={change} />,
    )
    await userEvent.tab()
    await userEvent.keyboard('{ArrowRight}')
    expect(change).toHaveBeenCalledTimes(1)
    expect(values()).toEqual([10, 20])
    rerender(<RangeSlider label="price" value={[30, 40]} onValueChange={change} />)
    expect(values()).toEqual([30, 40])
  })

  it('tells a form about each change once, submits both ends and goes back on reset', async () => {
    const heard = vi.fn()
    const { container } = render(
      <form
        onChange={({ target }: { target: unknown }) =>
          target instanceof HTMLInputElement && heard(target.value)
        }
      >
        <RangeSlider label="price" name="price" defaultValue={[20, 60]} />
      </form>,
    )
    const form = container.querySelector('form') as HTMLFormElement
    const sent = () => new FormData(form).getAll('price')
    const native = vi.fn()
    form.addEventListener('input', () => native(sent()))
    act(() => upper().focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(heard.mock.calls).toEqual([['61']])
    expect(native.mock.calls).toEqual([[['20', '61']]])
    act(() => form.reset())
    expect(values()).toEqual([20, 60])
    expect(sent()).toEqual(['20', '60'])
    expect(native).toHaveBeenCalledTimes(1)
  })

  it('says nothing to a form when the page changes it', async () => {
    const heard = vi.fn()
    render(<Page onInput={heard} />)
    act(() => upper().focus())
    await userEvent.keyboard('{ArrowRight}')
    expect(heard).toHaveBeenCalledTimes(1)
    await userEvent.click(screen.getByRole('button'))
    expect(values()).toEqual([3, 4])
    expect(heard).toHaveBeenCalledTimes(1)
  })

  it('makes sense of values that make none', () => {
    const { rerender } = render(<RangeSlider label="price" value={[80, 20]} />)
    expect(values()).toEqual([20, 80])
    rerender(<RangeSlider label="price" value={[Number.NaN, 500]} />)
    expect(values()).toEqual([0, 100])
    rerender(<RangeSlider label="price" value={[5, 5]} min={5} max={5} />)
    screen.getByText('5 to 5')
  })

  it('goes the way the page reads', async () => {
    render(
      <div style={{ direction: 'rtl' }}>
        <RangeSlider label="price" defaultValue={[20, 60]} />
      </div>,
    )
    act(() => lower().focus())
    await userEvent.keyboard('{ArrowLeft}')
    expect(values()).toEqual([21, 60])
    // Lit from the right: a fifth is left out there.
    const lit = document.querySelector<HTMLElement>('.dw-slider-wire[data-signal="lit"]')
    expect(lit?.style.clipPath).toBe('inset(0 21% 0 40%)')
  })

  it('says what is wrong, and cannot be moved or sent while disabled', async () => {
    const field = (disabled: boolean) => (
      <form>
        <RangeSlider
          label="price"
          name="price"
          description="For a night."
          error="Too narrow."
          disabled={disabled}
        />
      </form>
    )
    const { container, rerender } = render(field(false))
    expect(lower().getAttribute('aria-invalid')).toBe('true')
    expect(descriptionOf(lower())).toBe('Too narrow.')
    rerender(field(true))
    expect(screen.queryByText('Too narrow.')).toBeNull()
    expect(lower().disabled).toBe(true)
    const form = container.querySelector('form') as HTMLFormElement
    expect([...new FormData(form)]).toEqual([])
  })
})
