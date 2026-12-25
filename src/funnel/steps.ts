import { largest } from '../engine/geometry'
import { amountOf, uniqueKeys } from '../plot/read'

export interface FunnelStep {
  key: string
  label: string
  /** How many got here. Not a number, or below zero, is a missing value. */
  value: number | null | undefined
}

export interface StepModel {
  key: string
  label: string
  value: number | null
  /** Width as a share of the widest. That of the step before when the value is missing. */
  wide: number
  /** Share of the first step. `null` when there is nothing to compare with. */
  ofFirst: number | null
  /** Share of the last known step before, which may be more than 1. */
  ofBefore: number | null
}

export function readSteps(steps: readonly FunnelStep[]): { steps: StepModel[]; empty: boolean } {
  const keys = uniqueKeys(steps.map(({ key }) => String(key)))
  const values = steps.map(({ value }) => amountOf(value))
  const known = values.flatMap((value) => value ?? [])
  const most = largest(known, 0)
  const [first] = known
  let before: number | null = null
  const share = (value: number | null, of: number | null | undefined) =>
    value === null || !of ? null : value / of
  return {
    empty: known.length === 0,
    steps: steps.map((step, i) => {
      const value = values[i] ?? null
      const model: StepModel = {
        key: keys[i] ?? '',
        label: step.label,
        value,
        wide: most > 0 ? (value ?? before ?? 0) / most : 0,
        ofFirst: before === null ? null : share(value, first),
        ofBefore: share(value, before),
      }
      before = value ?? before
      return model
    }),
  }
}
