import type { Demo } from '../../site/demo'
import { Kbd } from '.'

function KbdDemo() {
  return (
    <>
      <span>
        search <Kbd keys="mod+k" />
      </span>
      <Kbd keys="mod+shift+p" />
      <Kbd keys="alt+arrowup" />
      <Kbd keys="escape" />
      <Kbd keys="mod++" />
    </>
  )
}

export default {
  title: 'Kbd',
  order: 79,
  note: 'Shows the keys of the device it is on.',
  code: '<Kbd keys="mod+k" />',
  Demo: KbdDemo,
} satisfies Demo
