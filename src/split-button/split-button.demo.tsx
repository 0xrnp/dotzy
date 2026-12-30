import { useState } from 'react'
import type { Demo } from '../../site/demo'
import type { ButtonTask } from '../button'
import { SplitButton } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

async function build({ report }: ButtonTask) {
  for (let i = 1; i <= 10; i++) {
    await wait(140)
    report(i / 10)
  }
}

let tries = 0
async function rebase() {
  await wait(1100)
  if (tries++ % 2 === 0) throw new Error('Two changes are about the same line')
}

const merges = [
  {
    value: 'merge',
    label: 'merge',
    run: () => wait(1200),
    busyLabel: 'merging',
    doneLabel: 'merged',
  },
  {
    value: 'squash',
    label: 'squash and merge',
    run: () => wait(1200),
    busyLabel: 'squashing',
    doneLabel: 'merged as one',
  },
  {
    value: 'rebase',
    label: 'rebase and merge',
    run: rebase,
    busyLabel: 'rebasing',
    doneLabel: 'rebased',
    failedLabel: 'conflict, try again',
  },
]

function SplitButtonDemo() {
  const [last, setLast] = useState('nothing yet')
  return (
    <>
      <SplitButton
        label="Merge the changes"
        pick="keep"
        actions={merges}
        onRunError={(error) => setLast(String(error))}
      />
      <SplitButton
        label="Build the site"
        variant="quiet"
        actions={[
          { value: 'build', label: 'build', run: build, busyLabel: 'building', doneLabel: 'built' },
          {
            value: 'clean',
            label: 'build without the cache',
            run: build,
            busyLabel: 'building all of it',
            doneLabel: 'all of it built',
          },
          { value: 'preview', label: 'build a preview', disabled: true },
        ]}
        items={[{ label: 'Settings', onSelect: () => setLast('settings') }]}
      />
      <SplitButton
        label="Send the message"
        size="small"
        actions={[
          { value: 'now', label: 'send', onSelect: () => setLast('sent now') },
          { value: 'later', label: 'send tomorrow', onSelect: () => setLast('sent tomorrow') },
        ]}
      />
      <SplitButton
        label="Not allowed"
        disabled
        actions={[
          { value: 'a', label: 'publish' },
          { value: 'b', label: 'publish quietly' },
        ]}
      />
      <p>last: {last}</p>
    </>
  )
}

export default {
  title: 'SplitButton',
  order: 2.5,
  note: 'One thing to do, and a menu with other ways to do it. While one of them runs, both parts wait.',
  code: `<SplitButton label="Merge the changes" pick="keep" actions={[
  { value: 'merge', label: 'merge', run: merge },
  { value: 'squash', label: 'squash and merge', run: squash },
]} />`,
  Demo: SplitButtonDemo,
} satisfies Demo
