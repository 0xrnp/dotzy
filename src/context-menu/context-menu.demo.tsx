import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { ContextMenu } from '.'

const box = { padding: '28px 20px', border: '1px dashed var(--dz-line)', width: '100%' }

function ContextMenuDemo() {
  const [last, setLast] = useState('nothing yet')
  const [logs, setLogs] = useState(true)
  const choose = (label: string) => ({ label, onSelect: () => setLast(label) })
  return (
    <>
      <ContextMenu
        aria-label="search service"
        style={box}
        items={[
          { ...choose('Restart'), shortcut: 'R' },
          { label: 'Move to', items: [choose('Mumbai'), choose('Frankfurt')] },
          { ...choose('Roll back'), disabled: true },
          { separator: true },
          { label: 'Keep logs', checked: logs, onCheckedChange: setLogs },
          { separator: true },
          { ...choose('Delete'), danger: true },
        ]}
      >
        right click, long press or press Shift F10
      </ContextMenu>
      <ContextMenu aria-label="empty area" style={box} items={[]}>
        an area with no actions
      </ContextMenu>
      <p>
        chose: {last}, logs {logs ? 'kept' : 'not kept'}
      </p>
    </>
  )
}

export default {
  title: 'ContextMenu',
  order: 28,
  note: 'A menu that belongs to an area. It is a shortcut, never the only way to an action.',
  code: '<ContextMenu items={actions}>the area</ContextMenu>',
  Demo: ContextMenuDemo,
} satisfies Demo
