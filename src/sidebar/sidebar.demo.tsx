import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { RenderLink } from '../link'
import { plainLink } from '../link/link'
import { createSidebarHandle, Sidebar, type SidebarGroup, SidebarTrigger } from '.'

const handle = createSidebarHandle()
const drawer = createSidebarHandle('(min-width: 0px)')

const groups: SidebarGroup[] = [
  {
    label: 'Work',
    items: [
      { label: 'Overview', href: '#/side/overview', icon: '◇' },
      { label: 'Inbox', href: '#/side/inbox', icon: '✉', badge: 12 },
      {
        label: 'Services',
        href: '#/side/services',
        icon: '▤',
        children: [
          { label: 'Checkout', href: '#/side/checkout' },
          { label: 'Search and recommendations', href: '#/side/search', badge: 2 },
        ],
      },
    ],
  },
  {
    label: 'Settings',
    items: [
      { label: 'Members', href: '#/side/members', icon: '◎' },
      { label: 'Billing', href: '#/side/billing' },
    ],
  },
]

function SidebarDemo() {
  const [current, setCurrent] = useState('#/side/inbox')
  // The demo moves the mark instead of leaving the page.
  const stay: RenderLink = (props) =>
    plainLink({
      ...props,
      onClick: (event) => {
        props.onClick?.(event)
        event.preventDefault()
        setCurrent(props.href)
      },
    })
  const shared = { items: groups, current, renderLink: stay }
  return (
    <>
      <SidebarTrigger handle={handle} />
      <Sidebar {...shared} handle={handle} />
      <Sidebar {...shared} label="Collapsed" defaultCollapsed />
      <SidebarTrigger handle={drawer} label="Open the drawer">
        open as a drawer
      </SidebarTrigger>
      <Sidebar {...shared} label="Drawer" handle={drawer} />
    </>
  )
}

export default {
  title: 'Sidebar',
  order: 63,
  wide: true,
  note: 'A wire runs down the side and its lit part glides to the current page. Narrow screens get a drawer.',
  code: 'const menu = createSidebarHandle()\n<SidebarTrigger handle={menu} />\n<Sidebar handle={menu} items={groups} current={path} />',
  Demo: SidebarDemo,
} satisfies Demo
