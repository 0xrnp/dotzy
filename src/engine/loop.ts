/** Something drawn that changes with time. */
export interface Moving {
  /** Advances by `dt` seconds. Returns true while more frames are needed. */
  step(dt: number): boolean
}

const awake = new Set<Moving>()
let request = 0
let last = 0

/** One loop for everything that moves. It stops by itself when nothing does. */
function frame(now: number): void {
  const dt = Math.min(0.1, Math.max(0, (now - last) / 1000))
  last = now
  for (const thing of awake) {
    try {
      if (!thing.step(dt)) awake.delete(thing)
    } catch (error) {
      // One that fails rests, and the others go on.
      awake.delete(thing)
      reportError(error)
    }
  }
  request = awake.size > 0 ? requestAnimationFrame(frame) : 0
}

export function wake(thing: Moving): void {
  awake.add(thing)
  if (request === 0) {
    last = performance.now()
    request = requestAnimationFrame(frame)
  }
}

/** For something that is gone. What is still there rests by itself. */
export function forget(thing: Moving): void {
  awake.delete(thing)
}
