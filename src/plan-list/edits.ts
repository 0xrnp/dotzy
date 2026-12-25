import type { PlanStep } from './plan-list'

/** The same id twice is one step. Its first place and its last words count. */
export function unique(steps: readonly PlanStep[]): readonly PlanStep[] {
  const byId = new Map(steps.map((step) => [step.id, step]))
  return byId.size === steps.length ? steps : [...byId.values()]
}

/** Not begun, so it can still change. */
const isOpen = (step: PlanStep | undefined) =>
  step !== undefined && (step.state === 'waiting' || step.state === 'dropped')

/** Null when nothing changes. */
export function renameStep(
  steps: readonly PlanStep[],
  id: string,
  text: string,
): PlanStep[] | null {
  const title = text.trim()
  const step = steps.find((one) => one.id === id)
  if (!step || title === '' || title === step.title) return null
  // It began in the meantime. What was written still counts, as a step of its own.
  if (!isOpen(step)) return addStep(steps, title)
  return steps.map((one) => {
    if (one !== step) return one
    if (one.change === 'added') return { ...one, title }
    const was = one.was ?? one.title
    return was === title
      ? { ...one, title, change: undefined, was: undefined }
      : { ...one, title, change: 'changed', was }
  })
}

export function addStep(steps: readonly PlanStep[], text: string): PlanStep[] | null {
  const title = text.trim()
  if (title === '') return null
  const ids = new Set(steps.map((step) => step.id))
  let number = steps.length + 1
  while (ids.has(`added ${number}`)) number++
  return [...steps, { id: `added ${number}`, title, state: 'waiting', change: 'added' }]
}

/** Null when there is no place to go, because what has begun stays where it is. */
export function moveStep(steps: readonly PlanStep[], id: string, by: -1 | 1): PlanStep[] | null {
  const from = steps.findIndex((step) => step.id === id)
  const step = steps[from]
  const other = steps[from + by]
  if (!step || !other || !isOpen(other)) return null
  return steps.map((one, i) => (i === from ? other : i === from + by ? step : one))
}

export const dropStep = (
  steps: readonly PlanStep[],
  id: string,
  state: 'waiting' | 'dropped',
): PlanStep[] => steps.map((step) => (step.id === id ? { ...step, state } : step))
