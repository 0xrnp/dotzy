import { Icon } from '../look/icon'
import { Diagram, type DiagramLink, type DiagramNode } from '../picture/diagram'
import { type LinkLook, linkLook, MARK_WORDS, type Mark } from '../picture/marks'
import { type PictureProps, Shell } from '../picture/picture'
import { unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { actorKey, arrangeSequence, lifeKey, textKey, wireKey } from './layout'
import './sequence.css'

export interface SequenceActor {
  id: string
  /** The id, when left out. */
  label?: string | undefined
}

export interface SequenceMessage {
  kind: 'message'
  /** Id of the actor that sends it. */
  from: string
  /** Id of the actor that gets it. The same id is a call to itself. */
  to: string
  text: string
  /** An answer to an earlier message. */
  reply?: boolean | undefined
  /** It breaks half way, and never arrives. */
  lost?: boolean | undefined
  /** It arrives, but it says that something failed, such as an error answer. */
  failed?: boolean | undefined
}

export interface SequenceNote {
  /** `note` is something an actor does or knows. `wait` is time that passes for it. */
  kind: 'note' | 'wait'
  /** Id of the actor. */
  on: string
  text: string
  /** `wrong` for a failure, such as a wait that ends in a timeout. */
  mark?: Mark | undefined
}

export type SequenceEvent = SequenceMessage | SequenceNote

/**
 * One step, as plain JSON. For example
 * `{ "caption": "The request gets lost.", "events": [{ "kind": "message", "from": "app",
 * "to": "server", "text": "GET /cart", "lost": true }] }`.
 */
export interface SequenceFrame extends Frame {
  /**
   * What this step adds. It goes below everything from the steps before it, which stay, so do not
   * repeat them. This is the one picture whose frames build on each other. Usually one event, or
   * none for a step that only explains something.
   */
  events?: readonly SequenceEvent[] | undefined
}

export interface SequenceWords {
  reply: string
  lost: string
  failed: string
  waits: string
  /** The sender and the receiver of a message. */
  route: (from: string, to: string) => string
}

export interface SequenceProps extends Omit<PictureProps<SequenceFrame, Mark>, 'markLabels'> {
  /** From left to right. */
  actors: readonly SequenceActor[]
  /** One picture for each step. */
  frames: readonly SequenceFrame[]
  /** Words for assistive technology. */
  words?: Partial<SequenceWords> | undefined
}

const ENGLISH: SequenceWords = {
  reply: 'answer',
  lost: 'lost on the way',
  failed: 'failure',
  waits: 'waits',
  route: (from, to) => `${from} to ${to}`,
}

function lookOf({ lost, failed, reply }: SequenceMessage, now: boolean): LinkLook {
  if (lost) return { signal: 'busy', value: 0.5, strands: 2, after: 'failed' }
  const strands = reply ? 1 : now ? 3 : 2
  if (failed) return { signal: 'down', strands }
  return { ...linkLook(now ? 'active' : 'done'), strands }
}

/** Who says what to whom, message by message, with time going down. */
export function Sequence({ actors, frames, step, describe, words, ...rest }: SequenceProps) {
  const { frame, step: at, played } = useFrame(frames, step)
  useProblems('Sequence', frames, ({ events = [] }) =>
    unknown(
      events.flatMap((event) => (event.kind === 'message' ? [event.from, event.to] : [event.on])),
      new Set(actors.map(({ id }) => id)),
      'in `events`, actor',
    ),
  )
  if (!frame) return null

  const say = { ...ENGLISH, ...words }
  const names = new Map(actors.map(({ id, label = id }) => [id, label]))
  const known = (id: string) => names.has(id)
  const all = frames.flatMap(({ events = [] }, step) =>
    events
      .filter((one) => (one.kind === 'message' ? known(one.from) && known(one.to) : known(one.on)))
      .map((event) => ({ event, step })),
  )
  const last = actors.at(-1)?.id

  const nodes: DiagramNode[] = [
    ...actors.map(({ id }) => ({
      id: lifeKey(id),
      content: <span className="dw-sequence-life" />,
    })),
    ...actors.map(({ id, label = id }) => ({
      id: actorKey(id),
      content: <span className="dw-picture-box dw-sequence-actor">{label}</span>,
    })),
    // Later events are there but cannot be seen, so the picture has its full height from the start.
    ...all.map(({ event, step }, i) => ({
      id: textKey(i),
      content: (
        <span
          className={event.kind === 'note' ? 'dw-picture-box dw-sequence-text' : 'dw-sequence-text'}
          data-kind={event.kind}
          data-when={step > at ? 'later' : step === at ? 'now' : undefined}
          data-mark={event.kind === 'message' ? undefined : event.mark}
          data-bad={(event.kind === 'message' && (event.lost || event.failed)) || undefined}
          data-side={event.kind === 'wait' && event.on === last ? 'left' : undefined}
        >
          {event.kind === 'wait' ? <span className="dw-sequence-bar dw-fill" /> : null}
          <span>{event.text}</span>
          {event.kind === 'message' && (event.lost || event.failed) ? <Icon name="close" /> : null}
        </span>
      ),
    })),
  ]
  const links: DiagramLink[] = [
    ...all.flatMap(({ event, step }, i): DiagramLink[] => {
      if (event.kind !== 'message' || step > at) return []
      return [
        {
          key: wireKey(i),
          from: event.from,
          to: event.to,
          look: lookOf(event, step === at),
          arrow: !event.lost,
        },
      ]
    }),
  ]

  const told = all.filter(({ step }) => step <= at)
  const tell = (event: SequenceEvent) => {
    const nameOf = (id: string) => names.get(id) ?? id
    if (event.kind !== 'message') {
      const mark = event.mark ? `, ${MARK_WORDS[event.mark]}` : ''
      return `${nameOf(event.on)}${event.kind === 'wait' ? ` ${say.waits}` : ''}: ${event.text}${mark}`
    }
    const { reply, lost, failed, text } = event
    const more = [reply && say.reply, lost && say.lost, failed && say.failed].filter(Boolean)
    return `${say.route(nameOf(event.from), nameOf(event.to))}: ${[text, ...more].join(', ')}`
  }
  const focus = (frame.events ?? []).flatMap((event) =>
    event.kind === 'message' ? [actorKey(event.from), actorKey(event.to)] : [actorKey(event.on)],
  )

  return (
    <Shell {...rest} caption={played ? undefined : frame.caption} legend={[]}>
      <Diagram
        label={rest.label}
        nodes={nodes}
        links={links}
        place={(sizes, room) =>
          arrangeSequence(
            actors.map(({ id }) => id),
            all.map(({ event }) => event),
            sizes,
            room,
          )
        }
        focus={focus}
      />
      {describe ? <p className="dw-hidden">{describe(frame)}</p> : null}
      {describe ? null : (
        <ol className="dw-hidden">
          {told
            .map(({ event }, i) => ({ key: textKey(i), text: tell(event) }))
            .map(({ key, text }) => (
              <li key={key}>{text}</li>
            ))}
        </ol>
      )}
    </Shell>
  )
}
