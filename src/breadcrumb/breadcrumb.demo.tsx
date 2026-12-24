import type { Demo } from '../../site/demo'
import type { RenderLink } from '../link'
import { plainLink } from '../link/link'
import { Breadcrumb } from '.'

// The demo stays on this page. An app passes its router's link, or nothing.
const stay: RenderLink = (props) =>
  plainLink({
    ...props,
    onClick: (event) => {
      props.onClick?.(event)
      event.preventDefault()
    },
  })

const path = [
  'Home',
  'Projects',
  'Payments platform',
  'Services',
  'Checkout',
  'Deployments',
  'Release 214',
].map((label, i) => ({ label, href: `#/crumb/${i}` }))

function BreadcrumbDemo() {
  return (
    <>
      <Breadcrumb items={path.slice(0, 3)} renderLink={stay} label="Short path" />
      <Breadcrumb items={path} renderLink={stay} label="Long path" />
      <div style={{ width: 240, maxWidth: '100%' }}>
        <Breadcrumb
          label="Narrow path"
          renderLink={stay}
          items={[
            ...path.slice(0, 4),
            { label: 'A release with a very long name indeed', href: '#/crumb/long' },
          ]}
        />
      </div>
    </>
  )
}

export default {
  title: 'Breadcrumb',
  order: 61,
  note: 'The way back, joined by short wires. When there is no room the middle folds into a menu.',
  code: '<Breadcrumb items={[{ label: "Home", href: "/" }, { label: "Billing", href: "/billing" }]} />',
  Demo: BreadcrumbDemo,
} satisfies Demo
