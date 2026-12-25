import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { Avatar } from '../avatar'
import { PromptInput } from '../prompt-input'
import { MentionField, type MentionSource, type MentionValue, mentionParts, useMentions } from '.'

const crew = [
  { id: 'u1', label: 'Ines Halloran', role: 'reads the harbour maps' },
  { id: 'u2', label: 'Tomas Reyk', role: 'keeps the lighthouse' },
  { id: 'u3', label: 'Asha Verma', role: 'counts the ferries' },
  { id: 'u4', label: 'Teo Lindqvist', role: 'on leave until spring', disabled: true },
  { id: 'u5', label: '田中 はる', role: 'draws the tide tables', keywords: ['Haru Tanaka'] },
]
const people: MentionSource = {
  trigger: '@',
  label: 'People',
  // Like a server that takes a while.
  options: async (query, signal) => {
    await new Promise((resolve) => setTimeout(resolve, 350))
    if (signal.aborted) return []
    if (query === '500') throw new Error('The list of people did not answer')
    const asked = query.trim().toLowerCase()
    return crew
      .filter(({ label, keywords = [] }) =>
        [label, ...keywords].some((name) => name.toLowerCase().includes(asked)),
      )
      .map(({ role, ...one }) => ({
        ...one,
        description: role,
        leading: <Avatar name={one.label} size={28} />,
      }))
  },
}
const places: MentionSource = {
  trigger: '#',
  label: 'Places',
  options: ['north pier', 'old quay', 'lighthouse', 'boat shed'].map((label) => ({
    id: label,
    label,
  })),
}

function MentionFieldDemo() {
  const [note, setNote] = useState<MentionValue>({
    text: '@Tomas Reyk could you look at the lamp? ',
    mentions: [{ trigger: '@', id: 'u2', label: 'Tomas Reyk', start: 0, end: 11 }],
  })
  const [sent, setSent] = useState<MentionValue>()
  const [tone, setTone] = useState('')
  const commands: MentionSource = {
    trigger: '/',
    label: 'Commands',
    options: [
      { id: 'short', label: 'short', description: 'Answer in a line or two' },
      { id: 'long', label: 'long', description: 'Take your time' },
      { id: 'table', label: 'table', description: 'Put it into rows' },
    ],
    onPick: ({ label }) => setTone(label),
  }
  const prompt = useMentions({ sources: [people, commands] })

  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <MentionField
        label="Note for the crew"
        description="@ for people, # for places"
        sources={[people, places]}
        value={note}
        onValueChange={setNote}
      />
      <p style={{ margin: 0, color: 'var(--dz-quiet)' }}>
        {note.mentions.length === 0
          ? 'It goes to nobody yet.'
          : `It goes to ${note.mentions.map(({ label }) => label).join(', ')}.`}
      </p>
      <div>
        <PromptInput
          {...prompt.props}
          label="Ask"
          placeholder="@ for people, / for commands"
          onSubmit={() => setSent(prompt.value)}
          actions={tone ? <span>answers: {tone}</span> : null}
        />
        {prompt.list}
      </div>
      {sent ? (
        <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>
          {mentionParts(sent).map((part) =>
            typeof part === 'string' ? part : <strong key={part.start}>{part.label}</strong>,
          )}
        </p>
      ) : null}
    </div>
  )
}

export default {
  title: 'MentionField',
  order: 19.1,
  note: 'A sign opens a list where you write. A mention goes as a whole, and comes back with undo. The same works in a PromptInput.',
  code: "<MentionField label=\"Note\" sources={[{ trigger: '@', label: 'People', options: findPeople }]} onValueChange={save} />",
  Demo: MentionFieldDemo,
} satisfies Demo
