import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Empty } from '.'

function EmptyDemo() {
  const [connected, setConnected] = useState(false)
  return (
    <Empty
      title={connected ? 'Source connected' : 'No data source yet'}
      connected={connected}
      action={
        <Button variant="quiet" onClick={() => setConnected((c) => !c)}>
          {connected ? 'disconnect' : 'connect a source'}
        </Button>
      }
    >
      {connected ? 'Rows will appear here shortly.' : 'Connect one and its rows appear here.'}
    </Empty>
  )
}

export default {
  title: 'Empty',
  order: 73,
  note: 'A broken wire that joins when there is something to join. Works for error pages too.',
  code: '<Empty title="No data source yet" connected={ready}>Connect one.</Empty>',
  Demo: EmptyDemo,
} satisfies Demo
