import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { plainLink } from '../link/link'
import { Wirework } from '../look/provider'
import {
  createSidebarHandle,
  Sidebar,
  type SidebarGroup,
  type SidebarProps,
  SidebarTrigger,
} from '.'

const items: SidebarGroup[] = [
  {
    label: 'Work',
    items: [
      { label: 'Inbox', href: '/inbox', badge: 3 },
      {
        label: 'Services',
        href: '/services',
        children: [{ label: 'Checkout', href: '/services/checkout' }],
      },
    ],
  },
]
const link = (name: string | RegExp) => screen.getByRole('link', { name })

const stay: NonNullable<SidebarProps['renderLink']> = (props) =>
  plainLink({
    ...props,
    rel: 'router',
    onClick: (event) => {
      props.onClick?.(event)
      event.preventDefault()
    },
  })

/** The test browser matches no media query, so say which one is narrow. */
function narrow(query: string) {
  const real = window.matchMedia
  vi.spyOn(window, 'matchMedia').mockImplementation((asked) =>
    Object.assign(real(asked), { matches: asked === query }),
  )
}

afterEach(() => vi.restoreAllMocks())

describe('Sidebar', () => {
  it('marks the current page, nested ones too, and is walked with Tab', async () => {
    render(<Sidebar items={items} current="/services/checkout" renderLink={stay} />)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    expect(link('Checkout').getAttribute('aria-current')).toBe('page')
    expect(link('Services').getAttribute('aria-current')).toBeNull()
    expect(link('Checkout').getAttribute('rel')).toBe('router')
    await userEvent.tab()
    expect(document.activeElement).toBe(link(/^Inbox ?, ?3$/))
    await userEvent.tab()
    expect(document.activeElement).toBe(link('Services'))
    await userEvent.tab()
    expect(document.activeElement).toBe(link('Checkout'))
  })

  it('collapses, keeps the names, and tells the app', async () => {
    const onCollapsedChange = vi.fn()
    render(
      <Wirework>
        <Sidebar items={items} current="/services/checkout" onCollapsedChange={onCollapsedChange} />
      </Wirework>,
    )
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(onCollapsedChange).toHaveBeenCalledWith(true)
    expect(screen.queryByRole('link', { name: 'Checkout' })).toBeNull()
    // The page is inside it, so the parent says so.
    expect(link('Services').getAttribute('aria-current')).toBe('true')
    link('Services').focus()
    await userEvent.tab({ shift: true })
    await waitFor(() => expect(document.querySelector('.ww-tooltip')?.textContent).toBe('Inbox'))
    expect(
      screen.getByRole('button', { name: 'Expand sidebar' }).getAttribute('aria-expanded'),
    ).toBe('false')
  })

  it('stays collapsed or not as its controlled prop says', async () => {
    render(<Sidebar items={items} collapsed={false} />)
    await userEvent.click(screen.getByRole('button', { name: 'Collapse sidebar' }))
    expect(screen.getByRole('link', { name: 'Checkout' })).toBeTruthy()
  })

  it('is a drawer when narrow: opens from the trigger, closes on a link or Escape', async () => {
    narrow('(max-width: 767px)')
    const handle = createSidebarHandle()
    render(
      <Wirework>
        <SidebarTrigger handle={handle} />
        <Sidebar handle={handle} items={items} renderLink={stay} />
      </Wirework>,
    )
    expect(screen.queryByRole('navigation')).toBeNull()
    const trigger = screen.getByRole('button', { name: 'Open menu' })
    const gone = () => waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    trigger.focus()
    await userEvent.keyboard('{Enter}')
    const drawer = await screen.findByRole('dialog', { name: 'Main' })
    expect(within(drawer).getByRole('navigation', { name: 'Main' })).toBeTruthy()
    await userEvent.keyboard('{Escape}')
    await gone()
    await waitFor(() => expect(document.activeElement).toBe(trigger))

    await userEvent.click(trigger)
    await screen.findByRole('dialog')
    await userEvent.click(link('Services'))
    await gone()
  })

  it('has no trigger and no drawer while there is room', () => {
    const handle = createSidebarHandle()
    render(
      <>
        <SidebarTrigger handle={handle} />
        <Sidebar handle={handle} items={items} />
      </>,
    )
    expect(screen.queryByRole('button', { name: 'Open menu' })).toBeNull()
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })
})
