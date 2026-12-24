import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { plainLink } from '../link/link'
import { Wirework } from '../look/provider'
import { NavigationMenu, type NavigationMenuEntry, type NavigationMenuProps } from '.'

const items: NavigationMenuEntry[] = [
  { label: 'Product', links: [{ label: 'Logs', href: '/logs', description: 'Every line.' }] },
  { label: 'Docs', href: '/docs' },
]

const renderLink: NonNullable<NavigationMenuProps['renderLink']> = (props) =>
  plainLink({
    ...props,
    rel: 'router',
    onClick: (event) => {
      props.onClick?.(event)
      event.preventDefault()
    },
  })

const setup = (props: Partial<NavigationMenuProps> = {}) =>
  render(
    <Wirework>
      <NavigationMenu items={items} renderLink={renderLink} {...props} />
    </Wirework>,
  )

describe('NavigationMenu', () => {
  it('opens a panel by keyboard and closes it with Escape', async () => {
    const onValueChange = vi.fn()
    setup({ onValueChange })
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    const trigger = screen.getByRole('button', { name: 'Product' })
    await userEvent.tab()
    expect(document.activeElement).toBe(trigger)
    await userEvent.keyboard('{Enter}')
    const logs = await screen.findByRole('link', { name: /Logs/ })
    expect(logs.getAttribute('href')).toBe('/logs')
    expect(logs.getAttribute('rel')).toBe('router')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    expect(onValueChange).toHaveBeenLastCalledWith('Product', expect.anything())
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(trigger.getAttribute('aria-expanded')).toBe('false'))
  })

  it('marks the current plain link', () => {
    setup({ current: '/docs' })
    const docs = screen.getByRole('link', { name: 'Docs' })
    expect(docs.getAttribute('aria-current')).toBe('page')
    expect(docs.getAttribute('rel')).toBe('router')
  })

  it('marks the panel that holds the current page, and the page in it', async () => {
    setup({ current: '/logs', value: 'Product' })
    expect(screen.getByRole('button', { name: 'Product' }).getAttribute('aria-current')).toBe(
      'true',
    )
    const logs = await screen.findByRole('link', { name: /Logs/ })
    expect(logs.getAttribute('aria-current')).toBe('page')
  })
})
