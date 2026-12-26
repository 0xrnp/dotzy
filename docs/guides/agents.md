---

title: AI chats and agents
description: Chats, thinking, tool calls that ask first, sources, plans and changes to accept, for tools around a model.
order: 10
---

# AI chats and agents

These pieces only draw. Calling a model is your own code, on your server, where
the key stays.

| For                                  | Use                                |
| ------------------------------------ | ---------------------------------- |
| a chat                               | `Conversation`, `PromptInput`      |
| an answer in Markdown                | `Markdown`                         |
| next questions, speaking             | `Suggestions`, `VoiceInput`        |
| what the model thought               | `Thinking`                         |
| one call of a tool, and asking first | `ToolCall`                         |
| where an answer comes from           | `Sources` with `SourceMark`        |
| an agent at work, and its plan       | `AgentRun`, `PlanList`, `Terminal` |
| changes to accept or refuse          | `DiffReview`                       |
| something the model made             | `ArtifactFrame`                    |
| the model, and how full it is        | `ModelPicker`, `TokenMeter`        |

## A chat

`Conversation` follows new text until the reader scrolls up. `PromptInput` sends
on Enter, turns into a stop button while `state` is `streaming`, and keeps the
text when `onSubmit` rejects.

```tsx
import { Conversation, type ConversationMessage, PromptInput } from '@0xrnp/dotzy'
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

Without `onStop` the stop button cannot be pressed. Pass the signal on to your
request, so that it really ends.

## An answer in Markdown

Text is shown as plain text until `renderContent` draws it. `Markdown` draws an
answer while it is written: what is still open is shown as if it were closed, and
what is finished is not drawn again. Keep the function outside your component, or
every message is drawn each time one grows.

```tsx
import { Conversation, type ConversationMessage, Markdown } from '@0xrnp/dotzy'

const renderContent = ({ id, role, content, state }: ConversationMessage) =>
  role === 'assistant' ? (
    <Markdown
      streaming={state === 'streaming'}
      headingLevel={3}
      idPrefix={`answer-${id}-`}
      dir="auto"
    >
      {content}
    </Markdown>
  ) : (
    <div style={{ whiteSpace: 'pre-wrap' }}>{content}</div>
  )

export function Answers({ messages }: { messages: ConversationMessage[] }) {
  return <Conversation label="chat" messages={messages} renderContent={renderContent} />
}
```

A model's answer is not trusted input, and `Markdown` does not trust it. HTML is
shown as text, links go only to the web, to mail and to your own site, and a picture
on another site is a link until somebody presses it: an address can carry away what
the model has read. `images` says which sites you trust.

Pictures from your own site load by default, so the reader's browser asks for the
address, with its cookies, as soon as the text is drawn. If something on your site
acts on a GET, such as `/logout`, a text can set it off. Turn all pictures off with
`images={() => false}`, or let only your folder of pictures through with
`images={(url) => /^\/pictures\/[\w-]+\.png$/.test(url)}`.

`idPrefix` keeps the headings of an answer apart from the rest of the page. Without
it `# Email` gets the id `email`: a script that looks for your field `email` can find
the heading first, and `# config` becomes `window.config`. Give each message its own,
and links between the headings of one answer still work.

## Asking before a tool runs

`onDecision` gets the decision and the input that the reader saw. Send that input
with it, and refuse on your server when it is not the one you would run. Give each
call a `key`, because two equal calls in a row cannot be told apart.

```tsx
import { Thinking, ToolCall } from '@0xrnp/dotzy'

interface Call {
  id: string
  name: string
  input: Record<string, unknown>
}

export function Answer({ thought, call }: { thought: string; call: Call }) {
  return (
    <>
      <Thinking text={thought} state="done" duration={12_000} />
      <ToolCall
        key={call.id}
        name={call.name}
        input={call.input}
        state="approval"
        onDecision={async (decision, input) => {
          const answer = await fetch(`/api/calls/${call.id}`, {
            method: 'POST',
            body: JSON.stringify({ decision, input }),
          })
          if (!answer.ok) throw new Error('not decided')
        }}
      />
    </>
  )
}
```

A press in the first 0.3 seconds does not count, so that nobody approves what has
just slid under the pointer. A test that presses Approve has to wait that long.
Characters that hide or turn text around are written out, such as `\u202E`.

## Watching an agent

Give `AgentRun` the steps as they are now, each with a `state`. A step of kind
`agent` runs its `children` on a wire of its own. An `approval` step that is
`running` asks the reader.

```tsx
import { type AgentStep, AgentRun, Terminal } from '@0xrnp/dotzy'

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
