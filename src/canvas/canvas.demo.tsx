import { useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { SegmentedControl } from '../toggle'
import {
  Canvas,
  CanvasControls,
  type CanvasHandle,
  type CanvasLink,
  type CanvasNode,
  type CanvasRoute,
} from '.'

interface Step extends CanvasNode {
  does: string
}

const steps: readonly Step[] = [
  { id: 'inbox', label: 'inbox', does: 'a letter arrives' },
  { id: 'read', label: 'read letter', does: 'finds names and dates', group: 'agent' },
  { id: 'look-up', label: 'look up', does: 'asks the archive', group: 'agent' },
  { id: 'draft', label: 'draft reply', does: 'writes two versions', group: 'agent' },
  { id: 'check', label: 'check facts', does: 'compares with the archive', group: 'agent' },
  { id: 'archive', label: 'archive', does: 'every letter since 1998' },
  { id: 'ines', label: 'Ines', does: 'approves or edits' },
  { id: 'send', label: 'send', does: 'by post or mail' },
]

const ways: readonly CanvasLink[] = [
  { from: 'inbox', to: 'read', signal: 'live' },
  { from: 'read', to: 'look-up', signal: 'live' },
  { from: 'read', to: 'draft', signal: 'live' },
  { from: 'archive', to: 'look-up', signal: 'live', kind: 'weak' },
  { from: 'look-up', to: 'draft', signal: 'live' },
  { from: 'draft', to: 'check', signal: 'busy' },
  { from: 'archive', to: 'check', kind: 'loose', signal: 'strained' },
  { from: 'check', to: 'ines', label: 'if sure' },
  { from: 'ines', to: 'send', signal: 'open' },
]

const routes = [
  { value: 'square', label: 'square' },
  { value: 'curve', label: 'curve' },
] as const

const chosen = { background: 'var(--dz-accent)', color: 'var(--dz-ground)' }

function CanvasDemo() {
  const canvas = useRef<CanvasHandle>(null)
  const [route, setRoute] = useState<CanvasRoute>('square')
  return (
    <>
      <Canvas
        ref={canvas}
        label="How a letter is answered"
        nodes={steps}
        links={ways.map((way) => ({ ...way, ends: { to: 'arrow' } }))}
        groups={[{ id: 'agent', label: 'Agent' }]}
        route={route}
        renderNode={({ label, does }, { selected }) => (
          <div style={{ padding: '4px 10px', pointerEvents: 'none' }}>
            <strong aria-hidden="true" style={selected ? chosen : undefined}>
              {label}
            </strong>
            <br />
            <small style={{ color: 'var(--dz-quiet)' }}>{does}</small>
          </div>
        )}
        style={{ height: 420 }}
      >
        <CanvasControls />
      </Canvas>
      <SegmentedControl label="Links" options={routes} value={route} onValueChange={setRoute} />
      <Button variant="quiet" onClick={() => canvas.current?.arrange()}>
        tidy up
      </Button>
    </>
  )
}

export default {
  title: 'Canvas',
  order: 118,
  note: 'Things on a surface with wires between them that go around what is in the way. Drag to rearrange, pinch or hold Ctrl or Cmd to zoom, and press a group to fold it.',
  code: `<Canvas label="Letters" nodes={[{ id: 'inbox', label: 'inbox' }, …]} links={[{ from: 'inbox', to: 'read', signal: 'live' }]}>
  <CanvasControls />
</Canvas>`,
  wide: true,
  Demo: CanvasDemo,
} satisfies Demo
