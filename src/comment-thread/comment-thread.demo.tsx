import { useState } from 'react'
import type { Demo } from '../../site/demo'
import { InlineEdit } from '../inline-edit'
import type { MentionSource } from '../mention-field'
import { type CommentDraft, type CommentReply, CommentThread, type ThreadComment } from '.'

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms))
const PEOPLE: MentionSource = {
  trigger: '@',
  label: 'People',
  options: [
    { id: 'ines', label: 'Ines Halloran' },
    { id: 'tomas', label: 'Tomas Reyk' },
    { id: 'layla', label: 'ليلى منصور', keywords: ['Layla'] },
  ],
}
const ME = 'Asha Verma'
const START: ThreadComment[] = [
  {
    id: 'a',
    author: 'Ines Halloran',
    date: '2026-03-02T09:12:00Z',
    text: 'The high water at the north pier is an hour early in this drawing.\nDid the clocks change in between?',
    replies: [
      {
        id: 'b',
        author: 'ليلى منصور',
        date: '2026-03-02T10:40:00Z',
        text: 'نعم، تغيّر التوقيت يوم الأحد. سأصحّح الجدول اليوم.',
      },
      { id: 'c', author: ME, date: '2026-03-02T11:05:00Z', text: 'Thank you both.', edited: true },
    ],
  },
  {
    id: 'd',
    author: 'Tomas Reyk',
    date: '2026-03-03T08:30:00Z',
    text: 'The colours of the buoys are right now.',
  },
]
const without = (comments: ThreadComment[], id: string): ThreadComment[] =>
  comments
    .filter((one) => one.id !== id)
    .map((one) => ({ ...one, replies: one.replies?.filter((reply) => reply.id !== id) }))

let tries = 0

function CommentThreadDemo() {
  const [comments, setComments] = useState(START)
  const [resolved, setResolved] = useState(false)

  const send = async ({ text, replyTo }: CommentDraft) => {
    await wait(900)
    // The first try finds no connection.
    if (tries++ === 0) throw new Error('No connection')
    const own: CommentReply = { id: `own ${tries}`, author: ME, date: Date.now(), text }
    setComments((all) =>
      replyTo === undefined
        ? [...all, own]
        : all.map((one) =>
            one.id === replyTo ? { ...one, replies: [...(one.replies ?? []), own] } : one,
          ),
    )
  }
  /** Only the writer can change what was written. */
  const mine = (comment: CommentReply): CommentReply =>
    comment.author === ME
      ? {
          ...comment,
          text: <InlineEdit label="Your comment" labelHidden defaultValue={`${comment.text}`} />,
        }
      : comment

  return (
    <CommentThread
      label="tide chart, north pier"
      comments={comments.map((one) => ({ ...mine(one), replies: one.replies?.map(mine) }))}
      onSend={send}
      onSendError={() => {}}
      mentionSources={[PEOPLE]}
      resolved={resolved}
      resolvedBy={ME}
      onResolvedChange={async (next) => {
        await wait(700)
        setResolved(next)
      }}
      rowActions={({ id, author }) =>
        author === ME
          ? [{ label: 'Delete', danger: true, onSelect: () => setComments(without(comments, id)) }]
          : []
      }
    />
  )
}

export default {
  title: 'CommentThread',
  order: 105.95,
  note: 'Comments with replies, joined by a wire. The first try to send fails, and the text stays.',
  code: '<CommentThread label="tide chart" comments={comments} onSend={send} onResolvedChange={save} />',
  Demo: CommentThreadDemo,
} satisfies Demo
