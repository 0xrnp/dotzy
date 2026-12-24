import { createContext, useContext } from 'react'

/**
 * One step of an explanation. A list of frames is plain JSON, without functions or elements, so a
 * person can write it, a function can make it and an AI can send it. Every frame is complete: it
 * says how things are in that step, not what changed since the last one.
 */
export interface Frame {
  /** One or two sentences: what happens in this step, and why. Words in `backticks` look like code. */
  caption: string
}

/** The step of the player around a picture. Null when there is no player. */
export const StepContext = createContext<number | null>(null)

export interface CurrentFrame<F> {
  /** Undefined only when there are no frames. */
  frame: F | undefined
  step: number
  /** True inside a `<Player>`, which shows the caption itself. */
  played: boolean
}

/** Picks the frame to show: `step` when it is given, else the step of the player around it. */
export function useFrame<F>(frames: readonly F[], step?: number): CurrentFrame<F> {
  const current = useContext(StepContext)
  const wanted = Math.round(step ?? current ?? 0) || 0
  const index = Math.min(frames.length - 1, Math.max(0, wanted))
  return { frame: frames[index], step: index, played: current !== null }
}
