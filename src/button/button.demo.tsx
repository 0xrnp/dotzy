import type { Demo } from '../../site/demo'
import { Button, type ButtonTask } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function upload({ report }: ButtonTask) {
  for (let i = 1; i <= 10; i++) {
    await wait(140)
    report(i / 10)
  }
}

let tries = 0
async function invite() {
  await wait(1100)
  if (tries++ % 2 === 0) throw new Error('The mail server did not answer')
}

function ButtonDemo() {
  return (
    <>
      <Button run={upload} busyLabel="saving" doneLabel="saved" failedLabel="could not save">
        save changes
      </Button>
      <Button
        variant="quiet"
        run={invite}
        busyLabel="sending"
        doneLabel="invite sent"
        failedLabel="not sent, try again"
        onRunError={() => {}}
      >
        send invite
      </Button>
      <Button disabled>not allowed</Button>
    </>
  )
}

export default {
  title: 'Button',
  order: 2,
  note: 'Give it a task and a wire under it shows the progress. It cannot be pressed twice.',
  code: '<Button run={save}>save changes</Button>',
  Demo: ButtonDemo,
} satisfies Demo
