import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Switch } from '.'

const checked = () => screen.getByRole('switch').getAttribute('aria-checked')
const signal = () => document.querySelector('[data-signal]')?.getAttribute('data-signal')

describe('Switch', () => {
  it('toggles from the keyboard and from its label, uncontrolled', async () => {
    const change = vi.fn()
    render(<Switch onCheckedChange={change}>night releases</Switch>)
    screen.getByRole('switch', { name: 'night releases' })
    expect(signal()).toBe('open')

    await userEvent.tab()
    expect(document.activeElement).toBe(screen.getByRole('switch'))
    await userEvent.keyboard(' ')
    expect(checked()).toBe('true')
    expect(signal()).toBe('live')
    await userEvent.keyboard('{Enter}')
    expect(checked()).toBe('false')

    await userEvent.click(screen.getByText('night releases'))
    expect(checked()).toBe('true')
    expect(change).toHaveBeenCalledTimes(3)
    expect(change.mock.lastCall?.[0]).toBe(true)
  })

  it('follows its prop when controlled', async () => {
    const change = vi.fn()
    const { rerender } = render(
      <Switch checked={false} onCheckedChange={change}>
        alerts
      </Switch>,
    )
    await userEvent.click(screen.getByRole('switch'))
    expect(change).toHaveBeenCalledOnce()
    expect(checked()).toBe('false')
    rerender(
      <Switch checked onCheckedChange={change}>
        alerts
      </Switch>,
    )
    expect(checked()).toBe('true')
  })

  it('ignores presses when disabled', async () => {
    const change = vi.fn()
    render(
      <Switch disabled onCheckedChange={change}>
        alerts
      </Switch>,
    )
    await userEvent.click(screen.getByText('alerts'))
    await userEvent.tab()
    await userEvent.keyboard(' ')
    expect(change).not.toHaveBeenCalled()
    expect(checked()).toBe('false')
  })

  it('submits its name with a form only when on', async () => {
    render(
      <form>
        <Switch name="alerts">alerts</Switch>
      </form>,
    )
    const form = document.querySelector('form') ?? undefined
    expect(new FormData(form).get('alerts')).toBeNull()
    await userEvent.click(screen.getByRole('switch'))
    expect(new FormData(form).get('alerts')).toBe('on')
  })
})
