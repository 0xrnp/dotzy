import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { HoldButton } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function refused() {
  await wait(900)
  throw new Error('The server refused')
}

function HoldButtonDemo() {
  const [gone, setGone] = useState(0)
  return (
    <>
      <HoldButton
        onHeld={() => setGone((n) => n + 1)}
        againLabel="press again to delete"
        holdingLabel="keep holding"
        doneLabel="deleted"
      >
        hold to delete
      </HoldButton>
      <HoldButton
        variant="quiet"
        onHeld={refused}
        onRunError={() => {}}
        busyLabel="removing"
        failedLabel="not removed, try again"
      >
        hold to remove
      </HoldButton>
      <HoldButton disabled onHeld={() => {}}>
        not allowed
      </HoldButton>
      <p>deleted {gone} times</p>
    </>
  )
}

export default {
  title: 'HoldButton',
  order: 25,
  note: 'For what cannot be undone. Hold it, or activate it twice if you cannot hold.',
  code: '<HoldButton onHeld={remove}>hold to delete</HoldButton>',
  Demo: HoldButtonDemo,
} satisfies Demo
