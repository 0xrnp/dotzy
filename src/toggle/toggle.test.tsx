import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { SegmentedControl, Toggle } from '.'

const options = [
  { value: 'hour', label: 'hour' },
  { value: 'day', label: 'day' },
  { value: 'year', label: 'year', disabled: true },
]
const radio = (name: string) => screen.getByRole('radio', { name })
const chosen = (name: string) => radio(name).getAttribute('aria-checked') === 'true'
const indicator = () => document.querySelector<HTMLElement>('.ww-segmented-indicator')

function setup(children: React.ReactNode) {
  const submit = vi.fn()
  render(
    <form
      onSubmit={(event) => {
        event.preventDefault()
        submit([...new FormData(event.currentTarget)])
      }}
    >
      {children}
      <button type="submit">send</button>
      <button type="reset">reset</button>
    </form>,
  )
  return {
    send: async () => {
      await userEvent.click(screen.getByRole('button', { name: 'send' }))
      return submit.mock.lastCall?.[0]
    },
    reset: () => userEvent.click(screen.getByRole('button', { name: 'reset' })),
  }
}

describe('Toggle', () => {
  it('stays pressed, submits while pressed, and resets', async () => {
    const { send, reset } = setup(<Toggle name="follow">follow</Toggle>)
    const toggle = screen.getByRole('button', { name: 'follow' })
    expect(await send()).toEqual([])
    toggle.focus()
    await userEvent.keyboard('{Enter}')
    expect(toggle.getAttribute('aria-pressed')).toBe('true')
    expect(await send()).toEqual([['follow', 'on']])
    await reset()
    expect(toggle.getAttribute('aria-pressed')).toBe('false')
  })

  it('shows what it is told, and ignores presses while disabled', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <Toggle pressed={false} onPressedChange={change}>
        follow
      </Toggle>,
    )
    await userEvent.click(screen.getByRole('button'))
    expect(change.mock.lastCall?.[0]).toBe(true)
    expect(screen.getByRole('button').getAttribute('aria-pressed')).toBe('false')
    change.mockClear()
    rerender(
      <Toggle disabled onPressedChange={change}>
        follow
      </Toggle>,
    )
    await userEvent.click(screen.getByRole('button'))
    expect(change).not.toHaveBeenCalled()
  })
})

describe('SegmentedControl', () => {
  it('always has one chosen, moves with arrows, submits and resets', async () => {
    const onValueChange = vi.fn()
    const { send, reset } = setup(
      <SegmentedControl
        label="Range"
        name="range"
        options={options}
        onValueChange={onValueChange}
      />,
    )
    expect(screen.getByRole('radiogroup', { name: 'Range' })).toBeTruthy()
    expect(chosen('hour')).toBe(true)
    await userEvent.click(radio('hour'))
    expect(chosen('hour')).toBe(true)
    await userEvent.keyboard('{ArrowRight}')
    expect(chosen('day')).toBe(true)
    expect(onValueChange).toHaveBeenCalledWith('day')
    expect(indicator()?.style.getPropertyValue('--ww-at')).toBe('1')
    expect(await send()).toEqual([['range', 'day']])
    await reset()
    expect(chosen('hour')).toBe(true)
  })

  it('shows the value and error it is given, and nothing changes while disabled', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <SegmentedControl label="Range" options={options} value="day" error="Too wide." />,
    )
    expect(chosen('day')).toBe(true)
    expect(screen.getByRole('radiogroup').getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Too wide.')).toBeTruthy()
    rerender(
      <SegmentedControl
        label="Range"
        options={options}
        value="day"
        disabled
        onValueChange={change}
      />,
    )
    await userEvent.click(radio('hour'))
    expect(change).not.toHaveBeenCalled()
  })
})
