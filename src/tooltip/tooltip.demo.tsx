import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Menu } from '../menu'
import { Tooltip } from '.'

function TooltipDemo() {
  return (
    <>
      <Tooltip content="Sends the change to everyone">
        <Button>publish</Button>
      </Tooltip>
      <Tooltip content="Refresh" side="right">
        <Button variant="quiet" aria-label="Refresh">
          ↻
        </Button>
      </Tooltip>
      <Tooltip
        content="A longer hint wraps onto a second line rather than running off the screen."
        side="bottom"
      >
        <Button variant="quiet">long hint</Button>
      </Tooltip>
      <Menu
        trigger={
          <Tooltip content="Actions">
            <Button variant="quiet" aria-label="Actions">
              …
            </Button>
          </Tooltip>
        }
        items={[{ label: 'Restart', onSelect: () => {} }]}
      />
    </>
  )
}

export default {
  title: 'Tooltip',
  order: 22,
  note: 'A hint on hover and keyboard focus. It is not a label.',
  code: '<Tooltip content="Refresh"><button aria-label="Refresh">↻</button></Tooltip>',
  Demo: TooltipDemo,
} satisfies Demo
