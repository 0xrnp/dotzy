import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Callout } from '.'

function CalloutDemo() {
  const [open, setOpen] = useState(true)
  return (
    <div style={{ display: 'grid', gap: 22, width: '100%' }}>
      <Callout title="Invoices go out on the first">You can change the day in settings.</Callout>
      <Callout signal="strained" title="The search service is slow">
        Results may take a few seconds longer than usual.
      </Callout>
      <Callout
        signal="failed"
        title="Payment did not go through"
        action={<Button variant="quiet">try again</Button>}
      >
        The bank declined the card. Nothing was charged.
      </Callout>
      {open ? (
        <Callout signal="done" title="Import finished" onDismiss={() => setOpen(false)} />
      ) : (
        <Button variant="quiet" onClick={() => setOpen(true)}>
          show it again
        </Button>
      )}
    </div>
  )
}

export default {
  title: 'Callout',
  order: 72,
  note: 'A message that sits in the page. The wire beside it says how bad it is.',
  code: '<Callout signal="failed" title="Payment did not go through">Nothing was charged.</Callout>',
  Demo: CalloutDemo,
} satisfies Demo
