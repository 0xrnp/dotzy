import { type CSSProperties, memo, type ReactNode, useState } from 'react'
import { Button } from '../button'
import type { Signal } from '../engine/signal'
import { Passing } from '../scroll-area/follow'
import { Wire } from '../wire'
import type { AgentDecision, AgentRunLabels } from './agent-run'
import type { Link } from './rows'
import { type AgentStep, isPending, type Summary } from './steps'
import { Elapsed } from './time'

/** Shared with the stylesheet: the width of a lane, and where a node sits in its row. */
const LANE = 18
const NODE_AT = 18
const NODE_ROOM = 5
/** A wire that changes lanes does so in the last part before the next node. */
const TURN = 36

const WIRE = { taper: false, swell: 0.3, sag: 5, gap: 5, every: 36, glow: 13 } as const

const middle = (lane: number) => (lane + 0.5) * LANE

/** Pieces of wire that hang from a row down to the next one. */
export const Links = memo(function Links({ links }: { links: string }) {
  const pieces: Link[] = JSON.parse(links)
  return pieces.map(({ id, from, to, signal, leaves, arrives }) => {
    // The engine keeps its ends 3px in, so pieces that go on have to reach a little further.
    const start = leaves ? NODE_ROOM : -2
    const end = arrives ? NODE_ROOM : -2
    const down = (key: string, shown: Signal, short: number) => (
      <Wire
        key={key}
        className="dw-run-wire"
        signal={shown}
        options={WIRE}
        style={{
          left: middle(from),
          top: start,
          width: `calc(100cqh - ${start + short}px)`,
          rotate: '90deg',
        }}
      />
    )
    if (from === to) return down(id, signal, end)
    const angle = Math.atan2(TURN, middle(to) - middle(from))
    const begin = leaves ? NODE_ROOM : 0
    return [
      // A row taller than usual leaves a stretch before the turn. On the way out, the wire it
      // leaves already runs there.
      to < from ? down(`${id} down`, 'done', TURN) : null,
      <Wire
        key={id}
        className="dw-run-wire"
        signal={signal}
        options={WIRE}
        style={{
          left: middle(from) + begin * Math.cos(angle),
          top: `calc(100% - ${TURN - begin * Math.sin(angle)}px)`,
          width: TURN / Math.sin(angle) - begin - (arrives ? NODE_ROOM : 0),
          rotate: `${angle}rad`,
        }}
      />,
    ]
  })
})

interface ApprovalProps {
  step: AgentStep
  labels: AgentRunLabels
  onDecision: ((step: AgentStep, decision: AgentDecision) => unknown) | undefined
}

function Approval({ step, labels, onDecision }: ApprovalProps) {
  const [chosen, setChosen] = useState<AgentDecision>()

  const decide = (decision: AgentDecision) => async () => {
    if (chosen) return
    setChosen(decision)
    try {
      await onDecision?.(step, decision)
    } catch (error) {
      setChosen(undefined)
      throw error
    }
  }

  return (
    <Passing className="dw-run-ask">
      <span className="dw-run-ask-label">{labels.approvalNeeded}</span>
      <strong>{step.title}</strong>
      {step.detail ? <div className="dw-run-detail">{step.detail}</div> : null}
      {onDecision ? (
        <div className="dw-run-ask-buttons">
          <Button
            run={decide('approve')}
            // Only the other one, because a disabled button loses the focus.
            disabled={chosen === 'deny'}
            doneLabel={labels.approved}
            failedLabel={labels.decisionFailed}
          >
            {labels.approve}
          </Button>
          <Button
            variant="quiet"
            run={decide('deny')}
            disabled={chosen === 'approve'}
            doneLabel={labels.denied}
            failedLabel={labels.decisionFailed}
          >
            {labels.deny}
          </Button>
        </div>
      ) : null}
    </Passing>
  )
}

export interface RowProps {
  rowKey: string
  step: AgentStep | null
  /** Counts of a fold, spelled out so that equal ones are equal. */
  fold: string | null
  openable: boolean
  open: boolean
  now: boolean
  lane: number
  lanes: number
  indent: number
  links: string
  detailId: string
  labels: AgentRunLabels
  onToggle: (key: string, open: boolean) => void
  onDecision: ((step: AgentStep, decision: AgentDecision) => unknown) | undefined
}

export const Row = memo(function Row({
  rowKey,
  step,
  fold,
  openable,
  open,
  now,
  lane,
  lanes,
  indent,
  links,
  detailId,
  labels,
  onToggle,
  onDecision,
}: RowProps) {
  const pending = step !== null && isPending(step)
  const hasDetail = step?.detail !== undefined && step.detail !== null
  const summary: Summary | null = fold === null ? null : JSON.parse(fold)
  const { duration } = labels

  let words: ReactNode
  let time: ReactNode = null
  if (summary) {
    words = (
      <span>
        {labels.steps(summary.count)}
        {summary.failed > 0 ? (
          <>
            {', '}
            <span className="dw-run-word">{labels.failures(summary.failed)}</span>
          </>
        ) : null}
        {summary.from !== undefined && summary.to !== undefined
          ? `, ${duration(summary.to - summary.from)}`
          : null}
      </span>
    )
  } else if (step) {
    const { state, startedAt, endedAt } = step
    const said =
      step.kind === 'approval'
        ? { done: labels.approved, stopped: labels.denied }[String(state)]
        : undefined
    const word = said ?? labels.states[state]
    // The node and the clock already say these two to the eye.
    const quiet = !said && (state === 'done' || state === 'running')
    words = (
      <span>
        <span className="dw-hidden">{labels.kinds[step.kind]}: </span>
        <span className="dw-run-title">{step.title}</span>
        <span className="dw-hidden">, </span>
        <span className={quiet ? 'dw-hidden' : 'dw-run-word'}>{word}</span>
      </span>
    )
    if (startedAt !== undefined) {
      if (state === 'running') time = <Elapsed since={startedAt} format={duration} />
      else if (endedAt !== undefined) time = duration(endedAt - startedAt)
    }
  }

  const style = { '--dw-run-lanes': lanes, '--dw-run-indent': indent } as CSSProperties
  return (
    <div
      className="dw-run-row"
      style={style}
      data-kind={step?.kind ?? 'fold'}
      data-state={step?.state ?? 'done'}
      data-now={pending ? 'approval' : now || undefined}
    >
      <span className="dw-run-rail" aria-hidden="true">
        <Links links={links} />
      </span>
      <span
        className="dw-run-node"
        aria-hidden="true"
        style={{ left: middle(lane), top: NODE_AT }}
      />
      {pending ? (
        <Approval step={step} labels={labels} onDecision={onDecision} />
      ) : (
        <>
          <div className="dw-run-line">
            {openable ? (
              <button
                type="button"
                className="dw-run-toggle"
                aria-expanded={open}
                aria-controls={open && hasDetail ? detailId : undefined}
                onClick={() => onToggle(rowKey, !open)}
              >
                {words}
                <span className="dw-run-mark" aria-hidden="true" />
              </button>
            ) : (
              <div className="dw-run-words">{words}</div>
            )}
            {time === null ? null : (
              <>
                <span className="dw-run-leader" aria-hidden="true" />
                <span className="dw-run-time">
                  <span className="dw-hidden">, </span>
                  {time}
                </span>
              </>
            )}
          </div>
          {open && hasDetail ? (
            <div id={detailId} className="dw-run-detail">
              {step?.detail}
            </div>
          ) : null}
        </>
      )}
    </div>
  )
})
