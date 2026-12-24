import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { RadioGroup } from '.'

const options = [
  { value: 'free', label: 'Free', description: 'One project.' },
  { value: 'team', label: 'Team' },
  { value: 'scale', label: 'Scale', disabled: true },
]
const radio = (name: string) => screen.getByRole('radio', { name })
const chosen = (name: string) => radio(name).getAttribute('aria-checked') === 'true'
const text = (element: Element) =>
  (element.getAttribute('aria-describedby') ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')

describe('RadioGroup', () => {
  it('chooses with arrows, submits with a form, and resets', async () => {
    const submit = vi.fn()
    const onValueChange = vi.fn()
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submit([...new FormData(event.currentTarget)])
        }}
      >
        <RadioGroup
          label="Plan"
          name="plan"
          options={options}
          defaultValue="free"
          onValueChange={onValueChange}
        />
        <button type="submit">send</button>
        <button type="reset">reset</button>
      </form>,
    )
    expect(screen.getByRole('radiogroup', { name: 'Plan' })).toBeTruthy()
    expect(text(radio('Free'))).toBe('One project.')
    await userEvent.tab()
    expect(document.activeElement).toBe(radio('Free'))
    await userEvent.keyboard('{ArrowDown}')
    expect(onValueChange).toHaveBeenCalledWith('team')
    expect(chosen('Team')).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'send' }))
    expect(submit).toHaveBeenLastCalledWith([['plan', 'team']])
    await userEvent.click(screen.getByRole('button', { name: 'reset' }))
    expect(chosen('Free')).toBe(true)
  })

  it('shows the value it is given and will not choose a disabled option', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <RadioGroup label="Plan" options={options} value="free" onValueChange={change} />,
    )
    await userEvent.click(radio('Team'))
    expect(change).toHaveBeenCalledWith('team')
    expect(chosen('Free')).toBe(true)
    change.mockClear()
    await userEvent.click(radio('Scale'))
    expect(change).not.toHaveBeenCalled()
    rerender(<RadioGroup label="Plan" options={options} value={null} />)
    expect(chosen('Free')).toBe(false)
  })

  it('wires up its description and error, and goes quiet while disabled', async () => {
    const { rerender } = render(
      <RadioGroup label="Plan" options={options} description="Billed monthly." />,
    )
    const group = screen.getByRole('radiogroup')
    expect(text(group)).toBe('Billed monthly.')
    rerender(<RadioGroup label="Plan" options={options} error="Choose one." />)
    expect(group.getAttribute('aria-invalid')).toBe('true')
    expect(text(group)).toBe('Choose one.')
    const change = vi.fn()
    rerender(
      <RadioGroup
        label="Plan"
        options={options}
        error="Choose one."
        disabled
        onValueChange={change}
      />,
    )
    expect(screen.queryByText('Choose one.')).toBeNull()
    await userEvent.click(radio('Team'))
    expect(change).not.toHaveBeenCalled()
  })
})
