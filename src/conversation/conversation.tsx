import {
  type ComponentPropsWithoutRef,
  memo,
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import { ScrollArea } from '../scroll-area'
import { JumpButton, Passing, useFollow } from '../scroll-area/follow'
import { Wire } from '../wire'
import { nextSpeech } from './speech'
import './conversation.css'

export type MessageState = 'streaming' | 'done' | 'failed' | 'stopped'

export interface ConversationMessage {
  id: string
  role: 'user' | 'assistant' | 'system'
  /** Shown as plain text unless `renderContent` does something else with it. */
  content: string
  state?: MessageState | undefined
  /** Buttons that belong to this message, such as copy. */
  actions?: ReactNode
}

/** What has arrived below since the reader scrolled away. */
export interface Unseen {
  messages: number
  /** Added to the message that was last then. */
  words: number
}

export interface ConversationLabels {
  user: string
  assistant: string
  system: string
  streaming: string
  failed: string
  stopped: string
  retry: string
  loadOlder: string
  loadingOlder: string
  loadOlderFailed: string
  jump: (unseen: Unseen) => string
}

const LABELS: ConversationLabels = {
  user: 'You',
  assistant: 'Assistant',
  system: 'Note',
  streaming: 'writing',
  failed: 'failed',
  stopped: 'stopped',
  retry: 'Try again',
  loadOlder: 'Load older messages',
  loadingOlder: 'Loading',
  loadOlderFailed: 'Not loaded, try again',
  jump: ({ messages, words }) =>
    messages > 0
      ? `${messages} new ${messages === 1 ? 'message' : 'messages'}`
      : words > 0
        ? `${words} new ${words === 1 ? 'word' : 'words'}`
        : 'Back to the end',
}

export interface ConversationProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className'> {
  className?: string | undefined
  /** Names the conversation. */
  label: string
  /** Oldest first. */
  messages: readonly ConversationMessage[]
  /**
   * Draws a message, for example as Markdown. Content from a model is untrusted, so do not turn it
   * into HTML without cleaning it. Keep the function the same between renders, or every message is
   * drawn again each time one changes.
   */
  renderContent?: ((message: ConversationMessage) => ReactNode) | undefined
  /** Adds a retry button to failed messages. */
  onRetry?: ((id: string) => void) | undefined
  /** Adds a button at the top. Leave out when there is nothing older. */
  onLoadOlder?: (() => Promise<unknown>) | undefined
  /** Called when `onLoadOlder` fails. */
  onLoadOlderError?: ((error: unknown) => void) | undefined
  empty?: ReactNode
  labels?: Partial<ConversationLabels> | undefined
}

const SIGNALS: Record<Exclude<MessageState, 'done'>, Signal> = {
  streaming: 'busy',
  failed: 'failed',
  stopped: 'open',
}
const WIRE = { taper: false, swell: 0.5, sag: 5, gap: 7, every: 70 } as const
/** Sentences kept for a screen reader that is still reading the ones before. */
const SAID_KEPT = 6

interface MessageProps {
  message: ConversationMessage
  who: string
  /** What the state is called, when there is something to say about it. */
  stateLabel: string | undefined
  retryLabel: string | undefined
  renderContent: ConversationProps['renderContent']
  onRetry: (id: string) => void
}

function sameProps(a: MessageProps, b: MessageProps) {
  const same = (x: object, y: object) =>
    Object.keys({ ...x, ...y }).every((key) => Object.is(Reflect.get(x, key), Reflect.get(y, key)))
  // An app that maps its own messages to ours makes new objects every time.
  return same({ ...a, message: null }, { ...b, message: null }) && same(a.message, b.message)
}

const Message = memo(function Message({
  message,
  who,
  stateLabel,
  retryLabel,
  renderContent,
  onRetry,
}: MessageProps) {
  const { role, content, state = 'done', actions } = message
  return (
    <li
      className="dw-message"
      data-role={role}
      data-state={state}
      aria-busy={state === 'streaming' || undefined}
    >
      <span className="dw-hidden">{who}: </span>
      <div className="dw-message-content" data-plain={renderContent ? undefined : ''}>
        {renderContent ? renderContent(message) : content}
      </div>
      {state === 'done' ? null : (
        <div className="dw-message-state">
          <Wire className="dw-message-wire" signal={SIGNALS[state]} options={WIRE} />
          <span>{stateLabel}</span>
          {retryLabel ? (
            <Passing>
              <Button variant="quiet" size="small" onClick={() => onRetry(message.id)}>
                {retryLabel}
              </Button>
            </Passing>
          ) : null}
        </div>
      )}
      {actions ? <div className="dw-message-actions">{actions}</div> : null}
    </li>
  )
}, sameProps)

/** Whole sentences of what has arrived since the first render. */
function useSpeech(messages: readonly ConversationMessage[], labels: ConversationLabels) {
  const [said, setSaid] = useState<{ id: number; text: string }[]>([])
  const heard = useRef<Map<string, { to: number; ended: boolean }> | null>(null)
  const count = useRef(0)
  const words = useRef(labels)
  words.current = labels

  useEffect(() => {
    const ended = (message: ConversationMessage) => message.state !== 'streaming'
    if (!heard.current) {
      heard.current = new Map(
        messages.map((m) => [m.id, { to: m.content.length, ended: ended(m) }] as const),
      )
      return
    }
    const fresh: string[] = []
    // From the end, up to what is known, so that older messages loaded above stay quiet.
    for (const message of messages.toReversed()) {
      const before = heard.current.get(message.id)
      const done = ended(message)
      if (before?.ended && done) break
      // A retry starts the message again.
      const from = before && before.to <= message.content.length && !before.ended ? before.to : 0
      const { text, to } = nextSpeech(message.content, from, done)
      heard.current.set(message.id, { to, ended: done })
      if (message.role === 'user') continue
      const { state } = message
      const outcome = state === 'failed' || state === 'stopped' ? words.current[state] : ''
      const line = [from === 0 && text ? `${words.current[message.role]}:` : '', text, outcome]
      fresh.unshift(line.filter(Boolean).join(' '))
    }
    const added = fresh.filter(Boolean).map((text) => ({ id: count.current++, text }))
    if (added.length > 0) setSaid((all) => [...all, ...added].slice(-SAID_KEPT))
  }, [messages])

  return said
}

/** Keeps the message being read where it is when older ones arrive above it. */
function useSteadyTop(
  messages: readonly ConversationMessage[],
  list: { current: HTMLElement | null },
  box: () => HTMLElement | null,
) {
  const latest = useRef(messages)
  latest.current = messages
  const first = useRef<{ id: string; top: number } | null>(null)
  const firstId = messages[0]?.id

  useLayoutEffect(() => {
    const view = box()
    if (!view || firstId === undefined) return
    const topOf = (index: number) => {
      const row = list.current?.children[index]
      return row ? row.getBoundingClientRect().top - view.getBoundingClientRect().top : undefined
    }
    const before = first.current
    if (before && before.id !== firstId) {
      const now = topOf(latest.current.findIndex((message) => message.id === before.id))
      // A browser that already made up for it leaves nothing to add.
      if (now !== undefined) view.scrollTop += now - before.top
    }
    const note = () => {
      const top = topOf(0)
      first.current = top === undefined ? null : { id: firstId, top }
    }
    note()
    view.addEventListener('scroll', note, { passive: true })
    return () => view.removeEventListener('scroll', note)
  }, [firstId, list, box])
}

const countWords = (text: string) => text.split(/\s+/).filter(Boolean).length

export function Conversation({
  className,
  label,
  messages,
  renderContent,
  onRetry,
  onLoadOlder,
  onLoadOlderError,
  empty = 'No messages yet',
  labels,
  ...rest
}: ConversationProps) {
  const words = { ...LABELS, ...labels }
  const { content: list, box, following, away, follow } = useFollow<HTMLOListElement>()
  useSteadyTop(messages, list, box)
  const said = useSpeech(messages, words)

  const last = messages.at(-1)
  // The last thing on screen when the reader left the end.
  const [left, setLeft] = useState<{ id: string; length: number } | null>(null)
  if (following && left) setLeft(null)
  if (!following && !left && last) setLeft({ id: last.id, length: last.content.length })
  const at = left ? messages.findIndex((message) => message.id === left.id) : -1
  const unseen: Unseen = {
    messages: at < 0 ? 0 : messages.length - 1 - at,
    words: left && at >= 0 ? countWords(messages[at]?.content.slice(left.length) ?? '') : 0,
  }

  // Sending a message is a wish to see what comes next.
  const lastId = useRef(last?.id)
  useEffect(() => {
    if (last && last.id !== lastId.current && last.role === 'user') follow()
    lastId.current = last?.id
  }, [last, follow])

  const retry = useRef(onRetry)
  retry.current = onRetry
  const tryAgain = useCallback((id: string) => retry.current?.(id), [])

  return (
    <div {...rest} className={className ? `dw-conversation ${className}` : 'dw-conversation'}>
      <ScrollArea label={label} className="dw-conversation-scroll">
        {onLoadOlder ? (
          <Passing className="dw-conversation-older">
            <Button
              variant="quiet"
              run={onLoadOlder}
              busyLabel={words.loadingOlder}
              doneLabel={words.loadOlder}
              failedLabel={words.loadOlderFailed}
              onRunError={onLoadOlderError}
            >
              {words.loadOlder}
            </Button>
          </Passing>
        ) : null}
        <ol ref={list} className="dw-conversation-list">
          {messages.map((message) => {
            const { state = 'done' } = message
            return (
              <Message
                key={message.id}
                message={message}
                who={words[message.role]}
                stateLabel={state === 'done' ? undefined : words[state]}
                retryLabel={state === 'failed' && onRetry ? words.retry : undefined}
                renderContent={renderContent}
                onRetry={tryAgain}
              />
            )
          })}
        </ol>
        {messages.length === 0 ? <div className="dw-conversation-empty">{empty}</div> : null}
      </ScrollArea>
      <JumpButton
        shown={away}
        onClick={() => {
          follow()
          // The button goes away, so focus moves to what it was about.
          box()?.focus({ preventScroll: true })
        }}
      >
        {words.jump(unseen)}
      </JumpButton>
      <div className="dw-hidden" aria-live="polite" aria-relevant="additions">
        {said.map(({ id, text }) => (
          <p key={id}>{text}</p>
        ))}
      </div>
    </div>
  )
}
