import type { Demo } from '../../site/demo'
import { CopyButton } from '.'

const COMMAND = 'npm install @0xrnp/dotzy'

async function invite() {
  await new Promise((resolve) => setTimeout(resolve, 900))
  return 'https://boats.example/join/7f3a'
}

let tries = 0
async function report() {
  await new Promise((resolve) => setTimeout(resolve, 600))
  if (tries++ % 2 === 0) throw new Error('The report is not ready')
  return 'Harbour report\nberths: 12\nfree: 3'
}

function CopyButtonDemo() {
  return (
    <div style={{ display: 'grid', gap: 22, justifyItems: 'start', width: '100%' }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 20px', alignItems: 'baseline' }}>
        <code>{COMMAND}</code>
        <CopyButton value={COMMAND} aria-label="Copy the command" />
      </div>
      <CopyButton value={invite} variant="solid" size="medium" busyLabel="making a link">
        copy an invite link
      </CopyButton>
      <CopyButton
        value={report}
        size="medium"
        doneLabel="report copied"
        failedLabel="not ready, try again"
        onCopyError={() => {}}
      >
        copy the report
      </CopyButton>
      <CopyButton value="">nothing to copy</CopyButton>
    </div>
  )
}

export default {
  title: 'CopyButton',
  order: 2.6,
  note: 'Copies a text and says so. The text can be made when it is pressed. If the browser refuses, the text is there to copy by hand.',
  code: '<CopyButton value={command} />',
  Demo: CopyButtonDemo,
} satisfies Demo
