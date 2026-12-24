import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Checkbox, CheckboxGroup, type CheckboxGroupProps } from '.'

const options = [
  { value: 'deploy', label: 'Deploys' },
  { value: 'error', label: 'Errors', description: 'Once each.' },
  { value: 'audit', label: 'Audit', disabled: true },
]
const box = (name: string) => screen.getByRole('checkbox', { name })
const state = (name: string) => box(name).getAttribute('aria-checked')
const text = (element: Element, attribute: string) =>
  (element.getAttribute(attribute) ?? '')
    .split(' ')
    .map((id) => document.getElementById(id)?.textContent ?? '')
    .join('')

function form(children: React.ReactNode) {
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
    submit,
    send: async () => {
      await userEvent.click(screen.getByRole('button', { name: 'send' }))
      return submit.mock.lastCall?.[0]
    },
    reset: () => userEvent.click(screen.getByRole('button', { name: 'reset' })),
  }
}

function Controlled({ onChange }: { onChange: (value: string[]) => void }) {
  const [value, setValue] = useState<string[]>([])
  return (
    <>
      <output>{value.join()}</output>
      <CheckboxGroup
        label="Email me"
        options={options}
        value={value}
        onValueChange={(next) => {
          onChange(next)
          setValue(next)
        }}
      />
    </>
  )
}

describe('Checkbox', () => {
  it('is ticked by its label and by Space, submits, and resets', async () => {
    const onCheckedChange = vi.fn()
    const { send, reset } = form(
      <Checkbox name="terms" onCheckedChange={onCheckedChange}>
        Accept
      </Checkbox>,
    )
    expect(await send()).toEqual([])
    await userEvent.click(screen.getByText('Accept'))
    expect(onCheckedChange.mock.lastCall?.[0]).toBe(true)
    expect(await send()).toEqual([['terms', 'on']])
    await reset()
    expect(state('Accept')).toBe('false')
    await userEvent.tab({ shift: true })
    await userEvent.tab({ shift: true })
    expect(document.activeElement).toBe(box('Accept'))
    onCheckedChange.mockClear()
    // Only the first call: the test browser then activates the label again, which real ones do not.
    await userEvent.keyboard(' ')
    expect(onCheckedChange.mock.calls[0]?.[0]).toBe(true)
  })

  it('shows what it is told when controlled, including mixed', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <Checkbox checked={false} onCheckedChange={change}>
        All
      </Checkbox>,
    )
    await userEvent.click(box('All'))
    expect(change).toHaveBeenCalled()
    expect(state('All')).toBe('false')
    rerender(<Checkbox indeterminate>All</Checkbox>)
    expect(state('All')).toBe('mixed')
  })

  it('cannot be changed while disabled, and says nothing is wrong', async () => {
    const change = vi.fn()
    render(
      <Checkbox disabled error="Needed." onCheckedChange={change}>
        Accept
      </Checkbox>,
    )
    await userEvent.click(box('Accept'))
    expect(change).not.toHaveBeenCalled()
    expect(screen.queryByText('Needed.')).toBeNull()
  })

  it('wires up its description and error', () => {
    const { rerender } = render(<Checkbox description="Kept for a month.">Logs</Checkbox>)
    expect(text(box('Logs'), 'aria-describedby')).toBe('Kept for a month.')
    rerender(
      <Checkbox description="Kept for a month." error="Needed.">
        Logs
      </Checkbox>,
    )
    expect(box('Logs').getAttribute('aria-invalid')).toBe('true')
    expect(text(box('Logs'), 'aria-describedby')).toBe('Needed.')
    expect(screen.getByText('Needed.').closest('[aria-live="polite"]')).not.toBeNull()
  })
})

describe('CheckboxGroup', () => {
  const setup = (props: Partial<CheckboxGroupProps> = {}) =>
    form(<CheckboxGroup label="Email me" name="mail" options={options} {...props} />)

  it('names the group and each box, and submits the ticked ones', async () => {
    const onValueChange = vi.fn()
    const { send, reset } = setup({ onValueChange, defaultValue: ['deploy'] })
    expect(screen.getByRole('group', { name: 'Email me' })).toBeTruthy()
    expect(text(box('Errors'), 'aria-describedby')).toBe('Once each.')
    await userEvent.click(screen.getByText('Once each.'))
    expect(onValueChange.mock.lastCall?.[0]).toEqual(['deploy', 'error'])
    expect(await send()).toEqual([
      ['mail', 'deploy'],
      ['mail', 'error'],
    ])
    await reset()
    expect(await send()).toEqual([['mail', 'deploy']])
  })

  it('ticks and clears all from the parent, leaving disabled ones alone', async () => {
    const { send } = setup({ selectAll: true })
    await userEvent.click(box('Deploys'))
    expect(state('Select all')).toBe('mixed')
    await userEvent.click(box('Select all'))
    expect(state('Deploys')).toBe('true')
    expect(state('Errors')).toBe('true')
    expect(state('Audit')).toBe('false')
    expect(await send()).toEqual([
      ['mail', 'deploy'],
      ['mail', 'error'],
    ])
  })

  it('works controlled, and every box is reachable by keyboard', async () => {
    const change = vi.fn()
    render(<Controlled onChange={change} />)
    await userEvent.tab()
    expect(document.activeElement).toBe(box('Deploys'))
    await userEvent.tab()
    expect(document.activeElement).toBe(box('Errors'))
    await userEvent.click(box('Errors'))
    await userEvent.click(box('Deploys'))
    expect(change).toHaveBeenLastCalledWith(['error', 'deploy'])
    expect(screen.getByRole('status').textContent).toBe('error,deploy')
  })

  it('takes no presses while disabled, and shows its error otherwise', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <CheckboxGroup label="Email me" options={options} disabled onValueChange={change} />,
    )
    await userEvent.click(box('Deploys'))
    expect(change).not.toHaveBeenCalled()
    rerender(<CheckboxGroup label="Email me" options={options} error="Pick one." />)
    expect(screen.getByText('Pick one.')).toBeTruthy()
    expect(text(screen.getByRole('group'), 'aria-describedby')).toContain('Pick one.')
  })
})
