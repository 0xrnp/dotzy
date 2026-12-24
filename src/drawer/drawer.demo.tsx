import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Drawer } from '.'

const SIDES = ['right', 'left', 'top', 'bottom'] as const

function DrawerDemo() {
  return (
    <>
      {SIDES.map((side) => (
        <Drawer
          key={side}
          side={side}
          trigger={<Button variant="quiet">from the {side}</Button>}
          title="Filters"
          description="Swipe it back to the edge on a touch screen."
          footer={(close) => <Button onClick={close}>apply</Button>}
        >
          <p>Show only the services that need attention.</p>
        </Drawer>
      ))}
      <Drawer
        side="bottom"
        trigger={<Button variant="quiet">long content</Button>}
        title="Release notes"
      >
        {Array.from({ length: 24 }, (_, i) => `1.${24 - i}`).map((version) => (
          <p key={version}>Version {version}: smaller bundles and clearer errors.</p>
        ))}
      </Drawer>
      <Drawer
        dismissible={false}
        trigger={<Button variant="quiet">must answer</Button>}
        title="Accept the terms"
        footer={(close) => <Button onClick={close}>accept</Button>}
      />
      <Button disabled>not allowed</Button>
    </>
  )
}

export default {
  title: 'Drawer',
  order: 27,
  note: 'A panel from an edge of the screen, for work that needs more room than a popover.',
  code: '<Drawer side="right" trigger={button} title="Filters">…</Drawer>',
  Demo: DrawerDemo,
} satisfies Demo
