import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Dialog } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let tries = 0
async function remove() {
  await wait(1200)
  if (tries++ % 2 === 0) throw new Error('The server did not answer')
}

function DialogDemo() {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Dialog
        trigger={<Button>delete service</Button>}
        title="Delete search?"
        description="It stops receiving requests at once. The first try here fails."
        footer={(close) => (
          <>
            <Button variant="quiet" onClick={close}>
              keep it
            </Button>
            <Button
              run={async ({ signal }) => {
                await remove()
                if (!signal.aborted) close()
              }}
              busyLabel="deleting"
              failedLabel="not deleted, try again"
              onRunError={() => {}}
            >
              delete it
            </Button>
          </>
        )}
      />
      <Dialog
        trigger={<Button variant="quiet">read the terms</Button>}
        title="Terms of use, with a long title that has to wrap on a small screen"
        footer={(close) => <Button onClick={close}>done</Button>}
      >
        {Array.from({ length: 14 }, (_, i) => i + 1).map((n) => (
          <p key={n}>
            {n}. The content scrolls inside the dialog, while the title and the buttons stay where
            they are.
          </p>
        ))}
      </Dialog>
      <Button variant="quiet" onClick={() => setOpen(true)}>
        must answer
      </Button>
      <Dialog
        open={open}
        onOpenChange={setOpen}
        dismissible={false}
        title="Accept the new plan"
        description="Escape and outside presses do nothing here."
        footer={(close) => <Button onClick={close}>accept</Button>}
      />
    </>
  )
}

export default {
  title: 'Dialog',
  order: 20,
  note: 'Focus goes in, stays in and comes back. Long content scrolls between a fixed title and footer.',
  code: '<Dialog trigger={<Button>open</Button>} title="Sure?" footer={(close) => …} />',
  Demo: DialogDemo,
} satisfies Demo
