import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Popover } from '.'

function PopoverDemo() {
  return (
    <>
      <Popover trigger={<Button>who is on call</Button>} title="On call this week" align="start">
        <p>The platform team, until Monday 10:00.</p>
      </Popover>
      <Popover
        trigger={<Button variant="quiet">above, no title</Button>}
        side="top"
        aria-label="Note"
      >
        <p>
          A long note wraps inside the popover and stays on the screen.
          averyveryverylongunbrokenidentifierthatmustwraptoo
        </p>
      </Popover>
      <Popover trigger={<Button disabled>not available</Button>}>Never shown</Popover>
    </>
  )
}

export default {
  title: 'Popover',
  order: 21,
  note: 'A small panel beside its button. Escape or an outside press closes it.',
  code: '<Popover trigger={<Button>details</Button>} title="Details">…</Popover>',
  Demo: PopoverDemo,
} satisfies Demo
