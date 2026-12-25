import {
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { Icon } from '../look/icon'
import { Menu, type MenuItem } from '../menu'
import { Status } from '../status'
import { type StepState, Steps } from '../steps'
import { readable, visibleIn } from '../thinking/visible'
import { Wire } from '../wire'
import { addStep, dropStep, moveStep, renameStep, unique } from './edits'
import './plan-list.css'

export type PlanStepState = 'waiting' | 'running' | 'done' | 'failed' | 'dropped'

export interface PlanStep {
  id: string
  title: string
  /** `dropped` steps stay in the list, so that everyone can see what will not happen. */
  state: PlanStepState
  /** What came of it, or why it was dropped. */
  note?: ReactNode
  /** That it was not in the first plan, or said something else there. */
  change?: 'added' | 'changed' | undefined
  /** What a changed step said before. */
  was?: string | undefined
}

export interface PlanListLabels {
  states: Record<PlanStepState, string>
  progress: (done: number, all: number) => string
  added: string
  changed: string
  /** On the button of a step that can be changed. */
  edit: (title: string) => string
  rename: string
  moveUp: string
  moveDown: string
  drop: string
  putBack: string
  /** Names the field for the new words of a step. */
  newTitle: (title: string) => string
  add: string
  addButton: string
  moved: (title: string, place: number, all: number) => string
}

const LABELS: PlanListLabels = {
  states: {
    waiting: 'waiting',
    running: 'running',
    done: 'done',
    failed: 'failed',
    dropped: 'dropped',
  },
  progress: (done, all) => `${done} of ${all} done`,
  added: 'added',
  changed: 'changed',
  edit: (title) => `Change: ${title}`,
  rename: 'Rename',
  moveUp: 'Move up',
  moveDown: 'Move down',
  drop: 'Drop',
  putBack: 'Put back',
  newTitle: (title) => `New words for: ${title}`,
  add: 'Add a step',
  addButton: 'Add',
  moved: (title, place, all) => `${title}, ${place} of ${all}`,
}

export interface PlanListProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'onChange' | 'color'> {
  className?: string | undefined
  /** What the plan is for. */
  label: string
  /** In the order of the plan. */
  steps: readonly PlanStep[]
  /**
   * Lets the reader rename, move, drop and add steps that have not begun. Called with the whole
   * new plan: keep it, and give it back as `steps`.
   */
  onChange?: ((steps: PlanStep[]) => void) | undefined
  empty?: ReactNode
  color?: Tone | undefined
  labels?: Partial<PlanListLabels> | undefined
}

const STATES: Record<PlanStepState, StepState> = {
  waiting: 'waiting',
  running: 'running',
  done: 'done',
  failed: 'failed',
  dropped: 'skipped',
}
const WIRE = { taper: false, swell: 0.4, sag: 4, every: 60, still: true } as const

/** Not one that belongs to a composition. Safari sends 229 for its end, and nothing else tells it. */
const isKey = (event: KeyboardEvent, key: 'Enter' | 'Escape') =>
  event.key === key && !event.nativeEvent.isComposing && event.keyCode !== 229

/** What an agent is going to do, and how far it is. */
export function PlanList({
  className,
  label,
  steps: given,
  onChange,
  empty = 'No plan yet',
  color,
  labels,
  ...rest
}: PlanListProps) {
  const words = { ...LABELS, ...labels }
  const steps = unique(given)
  const [editing, setEditing] = useState<{ id: string; was: string; text: string } | null>(null)
  const [draft, setDraft] = useState('')
  const [adding, setAdding] = useState(false)
  const [moved, setMoved] = useState('')
  const field = useRef<HTMLInputElement>(null)
  const adder = useRef<HTMLInputElement>(null)
  const root = useRef<HTMLDivElement>(null)
  /** The step whose button takes the focus after its field is gone. */
  const back = useRef<string | null>(null)

  const planned = steps.filter(({ state }) => state !== 'dropped')
  const done = planned.filter(({ state }) => state === 'done').length
  const running = steps.some(({ state }) => state === 'running')
  const over = planned.length > 0 && done === planned.length
  const failed = !running && steps.some(({ state }) => state === 'failed')
  const signal: Signal = running ? 'busy' : failed ? 'failed' : over ? 'done' : 'idle'
  const news = useNews(steps, words)

  // The agent took the step away while someone was writing in it. The words go where they can stay.
  const lost = editing !== null && !steps.some(({ id }) => id === editing.id)
  const orphan = lost ? (editing.text === editing.was ? '' : editing.text.trim()) : null
  useEffect(() => {
    if (orphan === null) return
    setEditing(null)
    setDraft((text) => [text.trim(), orphan].filter(Boolean).join('; '))
    adder.current?.focus()
  }, [orphan])

  // The menu that opened the field is gone with its button, and takes the focus along.
  const editingId = editing?.id
  useEffect(() => {
    if (editingId !== undefined) field.current?.focus()
  }, [editingId])

  useEffect(() => {
    const id = editing === null ? back.current : null
    if (id === null) return
    back.current = null
    const buttons = root.current?.querySelectorAll<HTMLElement>('[data-step]') ?? []
    for (const button of buttons) if (button.dataset.step === id) button.focus()
  }, [editing])

  // A field that is taken off the page can still lose the focus, which must not save it again.
  const isEditing = useRef(false)
  isEditing.current = editing !== null
  const finish = (keep: boolean, refocus: boolean) => {
    if (!editing || !isEditing.current) return
    isEditing.current = false
    if (keep) {
      const next = renameStep(steps, editing.id, editing.text)
      if (next) onChange?.(next)
    }
    if (refocus) back.current = editing.id
    setEditing(null)
  }
  const add = () => {
    const next = addStep(steps, draft)
    if (!next) return
    onChange?.(next)
    setDraft('')
    adder.current?.focus()
  }

  const actionsOf = (step: PlanStep, index: number): MenuItem[] => {
    if (step.state === 'dropped') {
      return [
        { label: words.putBack, onSelect: () => onChange?.(dropStep(steps, step.id, 'waiting')) },
      ]
    }
    const move = (by: -1 | 1) => {
      const next = moveStep(steps, step.id, by)
      return {
        disabled: next === null,
        onSelect: () => {
          if (!next) return
          onChange?.(next)
          setMoved(words.moved(readable(step.title), index + by + 1, steps.length))
        },
      }
    }
    return [
      {
        label: words.rename,
        onSelect: () => setEditing({ id: step.id, was: step.title, text: step.title }),
      },
      { label: words.moveUp, ...move(-1) },
      { label: words.moveDown, ...move(1) },
      { separator: true },
      { label: words.drop, onSelect: () => onChange?.(dropStep(steps, step.id, 'dropped')) },
    ]
  }

  const line = (step: PlanStep, index: number) => {
    if (editing?.id === step.id) {
      return (
        <span className="dz-planlist-field">
          <input
            ref={field}
            className="dz-planlist-input"
            aria-label={words.newTitle(readable(step.title))}
            value={editing.text}
            enterKeyHint="done"
            onFocus={(event) => event.target.select()}
            onChange={(event) => setEditing({ ...editing, text: event.target.value })}
            onBlur={() => finish(true, false)}
            onKeyDown={(event) => {
              if (isKey(event, 'Escape')) {
                // It closes the field, and not the window that the plan may stand in.
                event.stopPropagation()
                finish(false, true)
              } else if (isKey(event, 'Enter')) {
                event.preventDefault()
                finish(true, true)
              }
            }}
          />
          <Wire className="dz-planlist-wire" signal="lit" options={WIRE} />
        </span>
      )
    }
    const title = readable(step.title)
    const can = onChange && (step.state === 'waiting' || step.state === 'dropped')
    return (
      <span className="dz-planlist-line">
        <span className="dz-planlist-title">
          {step.state === 'dropped' ? <s>{title}</s> : title}
          {step.change ? <span className="dz-planlist-change"> {words[step.change]}</span> : null}
          {step.was && step.was !== step.title ? (
            <del className="dz-planlist-was">{readable(step.was)}</del>
          ) : null}
        </span>
        {can ? <More id={step.id} name={words.edit(title)} items={actionsOf(step, index)} /> : null}
      </span>
    )
  }

  return (
    <div
      {...rest}
      ref={root}
      tabIndex={-1}
      className={className ? `dz-planlist ${className}` : 'dz-planlist'}
    >
      <div className="dz-planlist-head">
        <span className="dz-planlist-label">{label}</span>
        {planned.length > 0 ? (
          <Status signal={signal} color={color} className="dz-planlist-progress">
            {words.progress(done, planned.length)}
          </Status>
        ) : null}
      </div>
      {steps.length > 0 ? (
        <Steps
          label={label}
          direction="vertical"
          aria-busy={running || undefined}
          color={color}
          stateLabels={{ ...words.states, skipped: words.states.dropped }}
          items={steps.map((step, i) => ({
            id: step.id,
            label: line(step, i),
            state: STATES[step.state],
            note: visibleIn(step.note, readable),
          }))}
        />
      ) : (
        <p className="dz-planlist-empty">{empty}</p>
      )}
      {onChange ? (
        <div className="dz-planlist-add">
          <span className="dz-planlist-field">
            <input
              ref={adder}
              className="dz-planlist-input"
              aria-label={words.add}
              placeholder={words.add}
              value={draft}
              enterKeyHint="done"
              onChange={(event) => setDraft(event.target.value)}
              onFocus={() => setAdding(true)}
              onBlur={() => setAdding(false)}
              onKeyDown={(event) => {
                if (!isKey(event, 'Enter')) return
                // A plan inside a form is not the form's button.
                event.preventDefault()
                add()
              }}
            />
            <Wire className="dz-planlist-wire" signal={adding ? 'lit' : 'idle'} options={WIRE} />
          </span>
          <Button variant="quiet" size="small" disabled={draft.trim() === ''} onClick={add}>
            {words.addButton}
          </Button>
        </div>
      ) : null}
      <span role="status" className="dz-hidden">
        {news}
      </span>
      <span role="status" className="dz-hidden">
        {moved}
      </span>
    </div>
  )
}

function More({ id, name, items }: { id: string; name: string; items: MenuItem[] }) {
  const button = useRef<HTMLButtonElement>(null)
  useLayoutEffect(() => {
    const element = button.current
    // The step begins, and someone was about to change it. The focus stays with the plan.
    return () => {
      const used = element === document.activeElement || element?.ariaExpanded === 'true'
      if (used) element?.closest<HTMLElement>('.dz-planlist')?.focus({ preventScroll: true })
    }
  }, [])
  return (
    <Menu
      align="end"
      items={items}
      trigger={
        <button
          ref={button}
          type="button"
          className="dz-planlist-more"
          data-step={id}
          aria-label={name}
        >
          <Icon name="more" />
        </button>
      }
    />
  )
}

/** Only so many changes are read out one by one. */
const MANY = 3

/** What changed since the last time, for people who cannot see it happen. */
function useNews(steps: readonly PlanStep[], words: PlanListLabels) {
  const [news, setNews] = useState('')
  const before = useRef<ReadonlyMap<string, PlanStepState> | null>(null)
  const latest = useRef({ steps, words })
  latest.current = { steps, words }
  const now = JSON.stringify(steps.map(({ id, state }) => [id, state]))

  // biome-ignore lint/correctness/useExhaustiveDependencies: `now` changes when there may be news
  useEffect(() => {
    const { steps, words } = latest.current
    const known = before.current
    before.current = new Map(steps.map(({ id, state }) => [id, state]))
    // The plan itself is there to be read when it comes.
    if (!known || known.size === 0) return
    const lines = steps
      .filter(({ id, state }) => known.get(id) !== state)
      .map(
        ({ id, title, state }) =>
          `${readable(title)}, ${known.has(id) ? words.states[state] : words.added}`,
      )
    if (lines.length === 0) return
    const planned = steps.filter(({ state }) => state !== 'dropped')
    const done = planned.filter(({ state }) => state === 'done').length
    setNews(
      [...(lines.length > MANY ? [] : lines), words.progress(done, planned.length)].join('. '),
    )
  }, [now])
  return news
}
