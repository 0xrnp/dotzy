import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { Markdown } from '../markdown'
import { Conversation, type ConversationMessage } from '.'

const reply =
  'The build got slower because **every test file now starts its own database**. ' +
  'There are 214 files, and each start takes about 0.4 seconds.\n\n' +
  '1. Start *one* database for the whole run\n' +
  '2. Give each file its own schema, in `test/setup.ts`:\n\n' +
  '   ```ts\n   await sql("create schema of_this_file")\n   ```\n\n' +
  'The tests stay apart from each other, and the build goes back to about two minutes. ' +
  'Shall I make that change?'

/** Outside the component, so that it stays the same and only the growing message is drawn. */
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

const first: ConversationMessage[] = [
  { id: 'a', role: 'system', content: 'Connected to the build logs' },
  { id: 'b', role: 'user', content: 'Why did the build get slower this week?' },
  { id: 'c', role: 'assistant', content: reply },
  { id: 'd', role: 'user', content: 'Yes. Keep the old way behind a flag.' },
  {
    id: 'e',
    role: 'assistant',
    content: 'I will add a flag called `SEPARATE_DATABASES` and',
    state: 'failed',
  },
]

const history = (count: number, before: number): ConversationMessage[] =>
  Array.from({ length: count }, (_, i) => {
    const n = before - count + i
    return n % 2 === 0
      ? { id: `old ${n}`, role: 'user', content: `Question ${n}: what changed in the build?` }
      : { id: `old ${n}`, role: 'assistant', content: `Answer ${n}. ${reply}` }
  })

function ConversationDemo() {
  const [messages, setMessages] = useState(first)
  const [older, setOlder] = useState(60)
  const timer = useRef<ReturnType<typeof setInterval>>(undefined)
  const count = useRef(0)
  useEffect(() => () => clearInterval(timer.current), [])

  const stop = (state: 'done' | 'stopped' | 'failed') => {
    clearInterval(timer.current)
    setMessages((all) => all.map((m) => (m.state === 'streaming' ? { ...m, state } : m)))
  }
  const stream = (id: string) => {
    stop('stopped')
    setMessages((all) => [
      ...all.filter((m) => m.id !== id),
      { id, role: 'assistant', content: '', state: 'streaming' },
    ])
    let length = 0
    timer.current = setInterval(() => {
      length += 4
      setMessages((all) =>
        all.map((m) => (m.id === id ? { ...m, content: reply.slice(0, length) } : m)),
      )
      if (length >= reply.length) stop('done')
    }, 40)
  }
  const ask = () => {
    const n = count.current++
    setMessages((all) => [
      ...all,
      { id: `ask ${n}`, role: 'user', content: 'Tell me again, please.' },
    ])
    stream(`reply ${n}`)
  }

  return (
    <div style={{ width: '100%', minWidth: 0 }}>
      <Conversation
        label="Conversation about the build"
        messages={messages}
        renderContent={renderContent}
        onRetry={stream}
        onLoadOlder={
          older > 0
            ? async () => {
                await new Promise((resolve) => setTimeout(resolve, 700))
                setMessages((all) => [...history(20, older), ...all])
                setOlder(older - 20)
              }
            : undefined
        }
        style={{ height: 460 }}
      />
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 24px', marginTop: 20 }}>
        <Button onClick={ask}>ask again</Button>
        <Button variant="quiet" onClick={() => stop('stopped')}>
          stop
        </Button>
        <Button
          variant="quiet"
          onClick={() => {
            stop('stopped')
            setOlder(0)
            setMessages(history(500, 1000))
          }}
        >
          show 500 messages
        </Button>
        <Button variant="quiet" onClick={() => setMessages([])}>
          clear
        </Button>
      </div>
    </div>
  )
}

export default {
  title: 'Conversation',
  order: 100,
  wide: true,
  note: 'It follows new text until you scroll up, then waits for you and counts what you missed.',
  code: '<Conversation label="Support" messages={messages} renderContent={renderMarkdown} />',
  Demo: ConversationDemo,
} satisfies Demo
