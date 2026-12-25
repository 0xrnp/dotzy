import { useState } from 'react'
import { Button } from '../button'
import { Diagram } from '../picture/diagram'
import { linkLook, type Mark } from '../picture/marks'
import { type PictureProps, Shell, TextList } from '../picture/picture'
import { unknown, useProblems } from '../picture/use-problems'
import { type Frame, useFrame } from '../player'
import { arrangeMachine } from './layout'
import './state-machine.css'

export interface MachineState {
  id: string
  /** The id, when left out. */
  label?: string | undefined
}

export interface MachineTransition {
  /** Id of the state it leaves. */
  from: string
  /** Id of the state it enters, which can be the same one. */
  to: string
  /** What has to happen. Several transitions can have the same event. */
  event: string
  /** Written on the wire instead of the event, for example with a condition: `third failure`. */
  label?: string | undefined
}

/**
 * One step, as plain JSON. For example
 * `{ "caption": "The third request fails.", "state": "open", "event": "failure" }`.
 */
export interface MachineFrame extends Frame {
  /** Id of the state the machine is in after this step. */
  state: string
  /** The event that led here from the state of the frame before. Its wire lights up. */
  event?: string | undefined
  /** A few letters under a state by its id, such as a counter. */
  notes?: Readonly<Record<string, string>> | undefined
}

export interface StateMachineProps extends Omit<PictureProps<MachineFrame, Mark>, 'markLabels'> {
  /** The states it can be in. */
  states: readonly MachineState[]
  /** What leads from one state to another. */
  transitions: readonly MachineTransition[]
  /** A story to play. Without it the reader fires the events with buttons. */
  frames?: readonly MachineFrame[] | undefined
  /** The current state, when the app decides. Use it with `onEvent`. */
  state?: string | undefined
  /** The first state, when left out. */
  defaultState?: string | undefined
  /**
   * The reader fired an event. Without `state` the machine then takes the first transition from the
   * current state that has this event.
   */
  onEvent?: ((event: string) => void) | undefined
  /** A few letters under a state by its id, when there are no frames. */
  notes?: Readonly<Record<string, string>> | undefined
  /** Names the buttons. */
  eventsLabel?: string | undefined
  /** Said before the name of the current state. */
  currentLabel?: string | undefined
}

/** How the machine got to its state. A new `turn` makes the light run again. */
interface Run {
  from: string | undefined
  event: string | undefined
  turn: number
}

const pairOf = ({ from, to }: MachineTransition) => JSON.stringify([from, to])

/** States and transitions. Plays a story from frames, or lets the reader fire the events. */
export function StateMachine({
  states,
  transitions,
  frames,
  step,
  state,
  defaultState = states[0]?.id ?? '',
  onEvent,
  notes,
  eventsLabel = 'Events',
  currentLabel = 'Current state',
  describe,
  ...rest
}: StateMachineProps) {
  const { frame, step: at, played } = useFrame(frames ?? [], step)
  useProblems('StateMachine', frames ?? [], ({ state, event }) => [
    ...unknown([state], new Set(states.map(({ id }) => id)), 'state'),
    ...unknown([event], new Set(transitions.map(({ event }) => event)), 'event'),
  ])
  const [own, setOwn] = useState(defaultState)
  const held = state ?? own
  const [seen, setSeen] = useState(held)
  const [fired, setFired] = useState<Run & { open: boolean }>({
    from: undefined,
    event: undefined,
    turn: 0,
    open: false,
  })
  if (held !== seen) {
    setSeen(held)
    const expected = transitions.some(
      ({ from, to, event }) => from === fired.from && to === held && event === fired.event,
    )
    // An app can also change the state by itself, for example when a timer ends.
    setFired(
      fired.open && expected
        ? { ...fired, open: false }
        : { from: seen, event: undefined, turn: fired.turn + 1, open: false },
    )
  }

  const current = frame?.state ?? held
  const run: Run = frame ? { from: frames?.[at - 1]?.state, event: frame.event, turn: at } : fired
  const ways = transitions.filter(({ from, to }) => from === run.from && to === current)
  const taken =
    ways.find(({ event }) => event === run.event) ??
    (run.from === current || run.event !== undefined ? undefined : ways[0])

  const names = new Map(states.map(({ id, label = id }) => [id, label]))
  const known = transitions.filter(({ from, to }) => names.has(from) && names.has(to))
  // Transitions between the same two states share a wire.
  const wires = new Map<string, MachineTransition[]>()
  for (const one of known) wires.set(pairOf(one), [...(wires.get(pairOf(one)) ?? []), one])
  const events = [...new Set(known.map(({ event }) => event))]
  const canFire = (event: string) =>
    known.some((one) => one.from === current && one.event === event)

  const fire = (event: string) => {
    if (!canFire(event)) return
    setFired({ from: current, event, turn: fired.turn + 1, open: true })
    const next = known.find((one) => one.from === current && one.event === event)
    if (next) setOwn(next.to)
    onEvent?.(event)
  }

  const words = frame?.notes ?? notes
  const lines =
    frame && describe
      ? [describe(frame)]
      : [
          `${currentLabel}: ${names.get(current) ?? current}`,
          ...states.map(({ id, label = id }) => {
            const out = known
              .filter(({ from }) => from === id)
              .map(({ to, event, label = event }) => `${label} → ${names.get(to)}`)
            return [`${label}${words?.[id] ? `, ${words[id]}` : ''}`, ...out].join('; ')
          }),
        ]

  return (
    <Shell {...rest} caption={played ? undefined : frame?.caption} legend={[]}>
      <Diagram
        label={rest.label}
        nodes={states.map(({ id, label = id }) => ({
          id,
          content: (
            <span
              className="dz-picture-box dz-machine-state"
              data-mark={id === current ? 'active' : undefined}
            >
              <span>{label}</span>
              {words?.[id] ? <small>{words[id]}</small> : null}
            </span>
          ),
        }))}
        links={[...wires].map(([key, shared]) => {
          const lit = taken !== undefined && shared.includes(taken)
          return {
            key,
            from: shared[0]?.from ?? '',
            to: shared[0]?.to ?? '',
            look: {
              ...linkLook(lit ? 'active' : undefined, true),
              ...(lit ? { turn: run.turn } : {}),
            },
            arrow: true,
            label: shared.map((one) => (
              <span
                key={`${one.event} ${one.label}`}
                className="dz-machine-event"
                data-taken={one === taken || undefined}
              >
                {one.label ?? one.event}
              </span>
            )),
          }
        })}
        place={(sizes, room) =>
          arrangeMachine(
            states.map(({ id }) => id),
            [...wires].map(([key, [one]]) => ({ key, from: one?.from ?? '', to: one?.to ?? '' })),
            sizes,
            room,
          )
        }
        focus={[current]}
      />
      <TextList lines={lines} />
      {frames ? null : (
        <>
          <fieldset className="dz-machine-buttons" aria-label={eventsLabel}>
            {events.map((event) => (
              <Button
                key={event}
                variant="quiet"
                disabled={!canFire(event)}
                focusableWhenDisabled
                onClick={() => fire(event)}
              >
                {event}
              </Button>
            ))}
          </fieldset>
          <p role="status" className="dz-hidden">
            {`${currentLabel}: ${names.get(current) ?? current}`}
            {words?.[current] ? `, ${words[current]}` : ''}
          </p>
        </>
      )}
    </Shell>
  )
}
