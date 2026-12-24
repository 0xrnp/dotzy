import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { ConfirmDialog } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

let tries = 0
async function publish() {
  await wait(1100)
  if (tries++ % 2 === 0) throw new Error('The server did not answer')
}

function ConfirmDialogDemo() {
  return (
    <>
      <ConfirmDialog
        trigger={<Button>publish</Button>}
        title="Publish the change?"
        description="Everyone sees it straight away. The first try in this demo fails."
        confirmLabel="publish"
        busyLabel="publishing"
        failedLabel="not published, try again"
        cancelLabel="not yet"
        onConfirm={publish}
        onConfirmError={() => {}}
      />
      <ConfirmDialog
        danger
        hold
        trigger={<Button variant="quiet">delete service</Button>}
        title="Delete search?"
        description="It stops receiving requests straight away."
        confirmLabel="hold to delete"
        holdingLabel="keep holding"
        againLabel="press again to delete"
        cancelLabel="keep it"
        onConfirm={() => wait(700)}
      />
      <ConfirmDialog
        danger
        trigger={<Button variant="quiet">long name</Button>}
        title="Delete payments-reconciliation-worker-ap-south-1-canary-deployment?"
        confirmLabel="delete"
        onConfirm={() => {}}
      />
      <Button disabled>not allowed</Button>
    </>
  )
}

export default {
  title: 'ConfirmDialog',
  order: 26,
  note: 'One question before something happens. It stays open while the work runs or fails.',
  code: '<ConfirmDialog danger hold trigger={button} title="Delete search?" onConfirm={remove} />',
  Demo: ConfirmDialogDemo,
} satisfies Demo
