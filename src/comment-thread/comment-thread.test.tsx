import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { Dotzy } from '../look/provider'
import { CommentThread, type CommentThreadProps, type ThreadComment } from '.'

const COMMENTS: ThreadComment[] = [
  {
    id: 'a',
    author: 'Ines',
    date: '2026-03-02T09:12:00Z',
    text: 'Is this right?',
    replies: [
      { id: 'b', author: 'Tomas', date: '2026-03-02T10:00:00Z', text: 'Yes.', edited: true },
    ],
  },
  { id: 'c', author: 'ليلى', date: '2026-03-03', text: 'شكرا' },
]
const View = (props: Partial<CommentThreadProps>) => (
  <Dotzy locale="en-GB">
    <CommentThread label="Tide chart" comments={COMMENTS} {...props} />
  </Dotzy>
)
const thread = () => screen.getByRole('region', { name: 'Tide chart' })
const button = (name: RegExp | string) => screen.getByRole<HTMLButtonElement>('button', { name })
const write = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Write a comment' })
const said = () => thread().querySelector(':scope > [role="status"]')?.textContent
/** A promise that the test ends when it wants to. */
function later() {
  let [accept, refuse] = [() => {}, (_: Error) => {}]
  const promise = new Promise<void>((resolve, reject) => {
    ;[accept, refuse] = [resolve, reject]
  })
  return {
    promise,
    accept: () => act(async () => accept()),
    refuse: () => act(async () => refuse(new Error('no'))),
  }
}

it('lists comments with their replies, authors and dates', () => {
  render(<View />)
  const replies = screen.getByRole('list', { name: 'Replies to Ines' })
  expect(within(replies).getAllByRole('listitem')).toHaveLength(1)
  expect(replies.textContent).toMatch(/Tomas.*2 Mar 2026.*edited.*Yes\./)
  // A day without a time is that day everywhere.
  expect(screen.getByText('3 Mar 2026').getAttribute('datetime')).toBe('2026-03-03')
  expect(screen.getByText('شكرا').getAttribute('dir')).toBe('auto')
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
})

it('writes the time of the server without its zone, and leaves out a date that is none', () => {
  const html = renderToString(
    <View comments={[...COMMENTS, { id: 'x', author: 'Teo', date: 'soon', text: 'Hm' }]} />,
  )
  expect(html).toMatch(/09:12/)
  expect(html).not.toMatch(/Invalid/)
})

it('sends a comment once, and empties the field when it is accepted', async () => {
  const work = later()
  const onSend = vi.fn(() => work.promise)
  render(<View onSend={onSend} />)
  await userEvent.type(write(), 'Good{Enter}{Enter}')
  await userEvent.click(button('Sending'))
  expect(onSend.mock.calls).toEqual([[{ text: 'Good', mentions: [], replyTo: undefined }]])
  expect(write().value).toBe('Good')
  await work.accept()
  expect(write().value).toBe('')
})

it('keeps the text when sending fails, to try it again', async () => {
  const onSend = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue(undefined)
  const onSendError = vi.fn()
  render(<View onSend={onSend} onSendError={onSendError} />)
  await userEvent.type(write(), 'Good{Enter}')
  expect(await screen.findByText('Not sent. Your text is still here.')).toBeTruthy()
  expect(onSendError).toHaveBeenCalledTimes(1)
  expect(write().value).toBe('Good')
  await userEvent.click(button('Send'))
  await waitFor(() => expect(write().value).toBe(''))
  expect(onSend).toHaveBeenCalledTimes(2)
})

it('replies to one comment, and comes back to where it was', async () => {
  const onSend = vi.fn().mockResolvedValue(undefined)
  render(<View onSend={onSend} />)
  // One level deep.
  expect(screen.queryByRole('button', { name: 'Reply to Tomas' })).toBeNull()
  await userEvent.click(button('Reply to Ines'))
  const field = screen.getByRole('textbox', { name: 'Reply to Ines' })
  expect(document.activeElement).toBe(field)
  await userEvent.type(field, 'x{Escape}')
  expect(field.isConnected).toBe(true)
  await userEvent.type(field, '{Backspace}{Escape}')
  expect(field.isConnected).toBe(false)
  expect(document.activeElement).toBe(button('Reply to Ines'))
  await userEvent.keyboard('{Enter}')
  await userEvent.keyboard('Thanks{Enter}')
  expect(onSend.mock.calls).toEqual([[{ text: 'Thanks', mentions: [], replyTo: 'a' }]])
  await waitFor(() => expect(document.activeElement).toBe(button('Reply to Ines')))
})

it('sends who was mentioned', async () => {
  const onSend = vi.fn().mockResolvedValue(undefined)
  const people = { trigger: '@', label: 'People', options: [{ id: 'u1', label: 'Ines' }] }
  render(<View onSend={onSend} mentionSources={[people]} />)
  await userEvent.type(write(), '@In')
  await screen.findByRole('option', { name: 'Ines' })
  await userEvent.keyboard('{Enter}{Enter}')
  expect(onSend.mock.lastCall?.[0]).toMatchObject({ text: '@Ines ', mentions: [{ id: 'u1' }] })
})

it('folds when it is resolved, can be read, and is opened again with what was written', async () => {
  const work = later()
  const onResolvedChange = vi.fn(() => work.promise)
  render(<View onSend={async () => {}} onResolvedChange={onResolvedChange} resolvedBy="Ines" />)
  await userEvent.type(write(), 'A draft')
  await userEvent.click(button('Resolve'))
  await userEvent.click(button('Resolving'))
  expect(onResolvedChange.mock.calls).toEqual([[true]])
  expect(screen.getByText('Is this right?')).toBeTruthy()
  await work.accept()
  expect(screen.queryByRole('list')).toBeNull()
  const fold = button('Tide chart Resolved by Ines, 3 comments')
  expect(fold.getAttribute('aria-expanded')).toBe('false')
  await userEvent.click(fold)
  expect(screen.getByRole('list', { name: 'Tide chart' })).toBeTruthy()
  expect(screen.queryByRole('textbox')).toBeNull()
  await userEvent.click(
    await screen.findByRole('button', { name: 'Open again' }, { timeout: 3000 }),
  )
  await waitFor(() => expect(write().value).toBe('A draft'))
  expect(onResolvedChange).toHaveBeenLastCalledWith(false)
})

it('stays open when it could not be resolved', async () => {
  const onResolvedChangeError = vi.fn()
  render(
    <View
      onResolvedChange={() => Promise.reject(new Error('no'))}
      onResolvedChangeError={onResolvedChangeError}
    />,
  )
  await userEvent.click(button('Resolve'))
  await waitFor(() => expect(button('Not saved')).toBeTruthy())
  expect(onResolvedChangeError).toHaveBeenCalledTimes(1)
  expect(screen.getByRole('list', { name: 'Tide chart' })).toBeTruthy()
})

it('says that a thread is resolved also when nobody knows by whom', () => {
  render(<View resolved />)
  expect(button('Tide chart Resolved, 3 comments')).toBeTruthy()
  expect(screen.queryByText('Is this right?')).toBeNull()
})

it('reads out what arrives, and not what was there', () => {
  const { rerender } = render(<View comments={[]} loading />)
  rerender(<View />)
  expect(said()).toBe('')
  const own = { id: 'd', author: 'Asha', text: 'Mine', signal: 'busy' } as const
  rerender(<View comments={[...COMMENTS, own]} />)
  expect(said()).toBe('')
  rerender(<View comments={[...COMMENTS, { ...own, signal: undefined }]} />)
  expect(said()).toBe('Asha: Mine')
  rerender(<View comments={[...COMMENTS, { ...own, signal: 'failed' }]} />)
  expect(said()).toBe('not sent ')
  const long = { id: 'e', author: 'Teo', date: Date.now(), text: 'word '.repeat(100) }
  rerender(<View comments={[...COMMENTS, long]} />)
  expect(said()).toMatch(/^Teo: word .{190,200}…$/)
  // Loaded later, from before all that was there.
  const old = { id: 'f', author: 'Teo', date: '2025-01-01', text: 'Old' }
  rerender(<View comments={[old, ...COMMENTS, long]} />)
  expect(said()).toMatch(/^Teo: word/)
  const [first, ...others] = COMMENTS
  if (!first) throw new Error('No comments')
  const replies = ['g', 'h'].map((id) => ({ id, author: 'Teo', date: Date.now(), text: id }))
  rerender(<View comments={[{ ...first, replies }, ...others]} />)
  expect(said()).toBe('2 new comments')
})

it('shows a comment that was not sent, with a way to try again', async () => {
  const onRetry = vi.fn()
  const failed = { id: 'd', author: 'Asha', text: 'Mine', signal: 'failed' } as const
  render(<View comments={[failed]} onRetry={onRetry} onSend={async () => {}} />)
  expect(screen.getByText('not sent')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Reply to Asha' })).toBeNull()
  await userEvent.click(button('Try again'))
  expect(onRetry).toHaveBeenCalledWith(failed)
})

function Page() {
  const [comments, setComments] = useState(COMMENTS)
  return (
    <View
      comments={comments}
      rowActions={({ id, author }) =>
        author === 'Ines' || author === 'Tomas'
          ? [
              {
                label: 'Delete',
                onSelect: () => setComments((all) => all.filter((one) => one.id !== id)),
              },
            ]
          : []
      }
    />
  )
}
it('has a menu where the page gives one, and keeps the focus when a comment is deleted', async () => {
  render(<Page />)
  expect(screen.queryByRole('button', { name: /ليلى/ })).toBeNull()
  await userEvent.click(button('Actions for the comment by Ines'))
  await userEvent.click(await screen.findByRole('menuitem', { name: 'Delete' }))
  await waitFor(() => expect(screen.queryByText('Is this right?')).toBeNull())
  await waitFor(() => expect(document.activeElement).toBe(thread()))
})

it('says when there is nothing, and copes with ids that come twice', () => {
  const problems = vi.spyOn(console, 'error').mockImplementation(() => {})
  const { rerender } = render(<View comments={[]} />)
  expect(screen.getByText('No comments yet')).toBeTruthy()
  rerender(<View comments={[...COMMENTS, ...COMMENTS]} />)
  expect(screen.getAllByText('Is this right?')).toHaveLength(2)
  expect(problems).not.toHaveBeenCalled()
  problems.mockRestore()
})

function Again() {
  const [signal, setSignal] = useState<'failed' | 'busy'>('failed')
  return (
    <View
      comments={[{ id: 'd', author: 'Asha', text: 'Mine', signal }]}
      onRetry={() => setSignal('busy')}
    />
  )
}

it('keeps the focus with a comment that is sent again', async () => {
  render(<Again />)
  button('Try again').focus()
  await userEvent.keyboard('{Enter}')
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  expect(document.activeElement).toBe(thread())
})
