import type { ReactNode } from 'react'

export type AgentStepKind = 'think' | 'tool' | 'message' | 'agent' | 'approval'
export type AgentStepState = 'waiting' | 'running' | 'done' | 'failed' | 'stopped'

export interface AgentStep {
  /** Unique in the whole run. */
  id: string
  /** An `agent` runs its children on a wire of its own. */
  kind: AgentStepKind
  title: string
  /**
   * An `approval` that is `running` waits for the reader. Set it to `done` when approved and to
   * `stopped` when denied.
   */
  state: AgentStepState
  /** Milliseconds since 1970, as from `Date.now()`. */
  startedAt?: number | undefined
  endedAt?: number | undefined
  /** Shown when the step is opened. Text stays text. */
  detail?: ReactNode
  children?: readonly AgentStep[] | undefined
}

export const isStarted = (step: AgentStep) => step.state !== 'waiting'
export const isPending = (step: AgentStep) => step.kind === 'approval' && step.state === 'running'

export const isEnded = (step: AgentStep) => step.state !== 'waiting' && step.state !== 'running'
/** It and everything under it has ended. */
const isOver = (step: AgentStep): boolean => isEnded(step) && (step.children ?? []).every(isOver)

export function* everyStep(steps: readonly AgentStep[]): Generator<AgentStep> {
  for (const step of steps) {
    yield step
    if (step.children) yield* everyStep(step.children)
  }
}

export interface Summary {
  count: number
  failed: number
  from: number | undefined
  /** Undefined while something is still running. */
  to: number | undefined
}

export function summarize(steps: readonly AgentStep[]): Summary {
  let count = 0
  let failed = 0
  let running = false
  let from = Number.POSITIVE_INFINITY
  let to = Number.NEGATIVE_INFINITY
  for (const step of everyStep(steps)) {
    count++
    if (step.state === 'failed') failed++
    if (step.state === 'running') running = true
    from = Math.min(from, step.startedAt ?? from)
    to = Math.max(to, step.endedAt ?? to)
  }
  return {
    count,
    failed,
    from: Number.isFinite(from) ? from : undefined,
    to: running || !Number.isFinite(to) ? undefined : to,
  }
}

/** One agent began before the other had ended. */
function overlaps(a: AgentStep, b: AgentStep): boolean {
  if (!isStarted(b)) return false
  if (!isEnded(a)) return true
  return a.endedAt !== undefined && b.startedAt !== undefined && b.startedAt < a.endedAt
}

/** Agents that ran at the same time as the one at `index`, which is the first of them. */
export function agentsTogether(steps: readonly AgentStep[], index: number): readonly AgentStep[] {
  let end = index + 1
  while (end < steps.length) {
    const next = steps[end]
    if (next?.kind !== 'agent') break
    if (!steps.slice(index, end).some((earlier) => overlaps(earlier, next))) break
    end++
  }
  return steps.slice(index, end)
}

/** What a long run puts away. It is worked out apart from the rows, so that it can be held still. */
export interface Tidy {
  /** The key of the fold each folded step is in. */
  folds: ReadonlyMap<string, string>
  /** Steps with children that are over and that the run has moved on from. */
  closed: ReadonlySet<string>
}

export type Toggled = ReadonlyMap<string, boolean>

/** A shorter fold would hide no more than it takes up. */
const WORTH_FOLDING = 3

export function tidy(steps: readonly AgentStep[], keep: number, toggled: Toggled): Tidy {
  const folds = new Map<string, string>()
  const closed = new Set<string>()

  const visit = (siblings: readonly AgentStep[]) => {
    const cut = siblings.findLastIndex(isStarted) + 1 - keep
    let groupEnd = 0
    let groupFolds = false
    let stretch: AgentStep[] = []
    const fold = () => {
      const first = stretch[0]
      if (first && stretch.length >= WORTH_FOLDING) {
        for (const step of stretch) folds.set(step.id, `fold ${first.id}`)
      }
      stretch = []
    }
    siblings.forEach((step, i) => {
      if (i >= groupEnd) {
        const group = step.kind === 'agent' ? agentsTogether(siblings, i) : [step]
        groupEnd = i + group.length
        // Agents that ran together fold together. A step the reader opened is being read.
        groupFolds = groupEnd <= cut && group.every((s) => isOver(s) && !toggled.get(s.id))
      }
      if (groupFolds) stretch.push(step)
      else fold()
      if (!step.children?.length) return
      visit(step.children)
      if (isOver(step) && siblings.slice(groupEnd).some(isStarted)) closed.add(step.id)
    })
    fold()
  }
  visit(steps)
  return { folds, closed }
}
