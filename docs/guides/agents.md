---

title: AI chats and agents
description: Conversation, PromptInput, AgentRun and Terminal, for chats and for watching an agent work.
order: 10
---

# AI chats and agents

The AI group has four pieces now: `Conversation`, `PromptInput`, `AgentRun` and
`Terminal`. They only draw. Calling a model is your own code, on your server,
where the key stays.

## A chat

`Conversation` follows new text until the reader scrolls up. `PromptInput` sends
on Enter, turns into a stop button while `state` is `streaming`, and keeps the
text when `onSubmit` rejects.

```tsx
import { Conversation, type ConversationMessage, PromptInput } from 'dotwork'
import { useRef, useState } from 'react'

export function Chat({ ask }: { ask: (text: string, signal: AbortSignal) => Promise<string> }) {
  const [messages, setMessages] = useState<ConversationMessage[]>([])
  const [streaming, setStreaming] = useState(false)
  const request = useRef<AbortController | null>(null)

  async function send(text: string) {
    const id = crypto.randomUUID()
    setMessages((all) => [
      ...all,
      { id: `${id}-q`, role: 'user', content: text },
      { id, role: 'assistant', content: '', state: 'streaming' },
    ])
    setStreaming(true)
    const { signal } = (request.current = new AbortController())
    const answer = (content: string, state: 'done' | 'failed' | 'stopped') =>
      setMessages((all) => all.map((m) => (m.id === id ? { ...m, content, state } : m)))
    try {
      answer(await ask(text, signal), 'done')
    } catch {
      answer('', signal.aborted ? 'stopped' : 'failed')
    } finally {
      setStreaming(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: 480 }}>
      <Conversation label="chat" messages={messages} />
      <PromptInput
        label="message"
        state={streaming ? 'streaming' : 'idle'}
        onSubmit={(text) => {
          void send(text)
        }}
        onStop={() => request.current?.abort()}
      />
    </div>
  )
}
```

Text is shown as plain text. Give `renderContent` to show Markdown, and only as
HTML that you have cleaned: a model's answer is not trusted input. Without
`onStop` the stop button cannot be pressed. Pass the signal on to your request, so
that it really ends.

## Watching an agent

Give `AgentRun` the steps as they are now, each with a `state`. A step of kind
`agent` runs its `children` on a wire of its own. An `approval` step that is
`running` asks the reader.

```tsx
import { type AgentStep, AgentRun, Terminal } from 'dotwork'

const steps: AgentStep[] = [
  { id: '1', kind: 'think', title: 'plan the change', state: 'done' },
  {
    id: '2',
    kind: 'agent',
    title: 'review helper',
    state: 'running',
    children: [{ id: '3', kind: 'tool', title: 'run the tests', state: 'running' }],
  },
  { id: '4', kind: 'approval', title: 'push to the branch', state: 'waiting' },
]

export function Run() {
  return (
    <>
      <AgentRun
        label="release notes agent"
        steps={steps}
        onDecision={async (step, decision) => {
          const answer = await fetch(`/api/approvals/${step.id}`, {
            method: 'POST',
            body: decision,
          })
          if (!answer.ok) throw new Error('not decided')
        }}
      />
      <Terminal label="test output" state="running" lines={['412 tests', '0 failed']} />
    </>
  )
}
```

An approval in the browser is only a wish. Check on your server who may approve,
and do the step there.
