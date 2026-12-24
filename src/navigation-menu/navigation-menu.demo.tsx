import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { RenderLink } from '../link'
import { plainLink } from '../link/link'
import { NavigationMenu, type NavigationMenuEntry } from '.'

const items: NavigationMenuEntry[] = [
  {
    label: 'Product',
    links: [
      { label: 'Deploys', href: '#/nav/deploys', description: 'Ship from a branch, roll back.' },
      { label: 'Logs', href: '#/nav/logs', description: 'Search every line for thirty days.' },
      { label: 'Metrics', href: '#/nav/metrics', description: 'Latency, errors and load.' },
      { label: 'Alerts', href: '#/nav/alerts', description: 'Hear about it before users do.' },
    ],
  },
  {
    label: 'Company',
    links: [
      { label: 'About', href: '#/nav/about' },
      { label: 'Careers', href: '#/nav/careers' },
    ],
  },
  { label: 'Pricing', href: '#/nav/pricing' },
  { label: 'Docs', href: '#/nav/docs' },
]

function NavigationMenuDemo() {
  const [current, setCurrent] = useState('#/nav/pricing')
  const stay: RenderLink = (props) =>
    plainLink({
      ...props,
      onClick: (event) => {
        props.onClick?.(event)
        event.preventDefault()
        setCurrent(props.href)
      },
    })
  return <NavigationMenu label="Site" items={items} current={current} renderLink={stay} />
}

export default {
  title: 'Navigation menu',
  order: 64,
  wide: true,
  note: 'A site header: plain links, and panels of links that explain themselves.',
  code: '<NavigationMenu items={[{ label: "Docs", href: "/docs" }, { label: "Product", links }]} />',
  Demo: NavigationMenuDemo,
} satisfies Demo
