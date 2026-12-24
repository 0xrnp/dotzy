import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { type PromptAttachment, PromptInput } from '.'

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

function PromptInputDemo() {
  const [streaming, setStreaming] = useState(false)
  const [offline, setOffline] = useState(false)
  const [files, setFiles] = useState<PromptAttachment[]>([])
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const count = useRef(0)
  useEffect(() => () => clearTimeout(timer.current), [])

  const stop = () => {
    clearTimeout(timer.current)
    setStreaming(false)
  }
  const send = async () => {
    await wait(700)
    if (offline) throw new Error('No connection')
    setFiles([])
    setStreaming(true)
    timer.current = setTimeout(stop, 4000)
  }
  const attach = async (chosen: File[]) => {
    const added = chosen.map((file) => ({ id: `file ${count.current++}`, name: file.name }))
    const ids = new Set(added.map((file) => file.id))
    setFiles((all) => [...all, ...added.map((file) => ({ ...file, state: 'uploading' as const }))])
    await wait(1500)
    setFiles((all) => all.map((file) => (ids.has(file.id) ? { ...file, state: 'done' } : file)))
  }

  return (
    <div style={{ display: 'grid', gap: 12, width: '100%', minWidth: 0 }}>
      <PromptInput
        label="Message"
        placeholder="Ask about the build"
        state={streaming ? 'streaming' : 'idle'}
        onSubmit={send}
        onStop={stop}
        maxLength={400}
        attachments={files}
        onAttach={attach}
        onRemoveAttachment={(id) => setFiles((all) => all.filter((file) => file.id !== id))}
        actions={
          <Button variant="quiet" aria-pressed={offline} onClick={() => setOffline(!offline)}>
            {offline ? 'go online' : 'go offline'}
          </Button>
        }
      />
      <PromptInput
        label="Closed conversation"
        value="This one is closed."
        disabled
        onSubmit={send}
      />
    </div>
  )
}

export default {
  title: 'PromptInput',
  order: 101,
  note: 'Enter sends, Shift and Enter adds a line. The text stays if sending fails.',
  code: '<PromptInput label="Message" onSubmit={send} onStop={stop} state={state} />',
  Demo: PromptInputDemo,
} satisfies Demo
