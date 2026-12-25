/** Why something cannot be heard. */
export type HearingTrouble =
  /** It comes from another place, which does not allow this page to read it. */
  | 'elsewhere'
  /** The same, and this page has it already. Then nobody hears it any more. */
  | 'silenced'
  /** Somebody else has it, or the browser cannot do it. */
  | 'closed'

export class HearingError extends Error {
  readonly why: HearingTrouble

  constructor(why: HearingTrouble) {
    super(why)
    this.why = why
  }
}

const PRESSES = ['pointerup', 'keydown', 'touchend'] as const

let shared: AudioContext | null = null
let holds = 0
let sleeps: ReturnType<typeof setTimeout> | undefined
/** Asked to sleep. For a moment after that it still says that it is running. */
let dozes = false
/** Milliseconds after the last one that it sleeps, so that a change of song does not wake it anew. */
const LINGERS = 1000

/** One for the whole page, because a browser allows only a few. `null` where there is no sound. */
export function pageAudio(): AudioContext | null {
  if (shared && shared.state !== 'closed') return shared
  holds = 0
  dozes = false
  try {
    shared = new AudioContext()
  } catch {
    shared = null
  }
  return shared
}

/** A browser lets it sound only after a press, so if it may not wake now, the next press does it. */
function rouse(context: AudioContext): void {
  if (context.state === 'running' && !dozes) return
  dozes = false
  const stop = () => {
    for (const press of PRESSES) removeEventListener(press, again)
  }
  const again = () => {
    if (holds > 0 && context.state !== 'closed') context.resume().then(stop, () => {})
    else stop()
  }
  for (const press of PRESSES) addEventListener(press, again, { passive: true })
  again()
}

/**
 * Keeps the audio of the page awake until the returned function is called. After the last one it
 * sleeps, or it would take power for nothing.
 */
export function holdAudio(): () => void {
  const context = pageAudio()
  if (!context) return () => {}
  holds++
  clearTimeout(sleeps)
  rouse(context)
  let held = true
  return () => {
    if (!held || context !== shared) return
    held = false
    if (--holds > 0) return
    clearTimeout(sleeps)
    sleeps = setTimeout(() => {
      dozes = true
      context.suspend().catch(() => {})
    }, LINGERS)
  }
}

/** An element can be given away only once in its life, so what came of it is kept. */
const known = new WeakMap<HTMLMediaElement, MediaElementAudioSourceNode>()

/** Whether it sounds through the audio of the page, now and for ever. */
export const isTaken = (element: HTMLMediaElement): boolean => known.has(element)

/** Reading it would give silence, and silence the player of the page as well. */
export function isElsewhere(element: HTMLMediaElement): boolean {
  const from = element.currentSrc || element.src
  if (!from || element.srcObject || element.crossOrigin !== null) return false
  try {
    const { protocol, origin } = new URL(from, document.baseURI)
    return protocol !== 'blob:' && protocol !== 'data:' && origin !== location.origin
  } catch {
    return false
  }
}

/**
 * The sound of a player on the page. From here on the player sounds through the audio of the page,
 * so take it only when that is awake and it is not from elsewhere. It stays joined to the speakers,
 * and keeps the audio awake for as long as it plays.
 */
export function hearElement(element: HTMLMediaElement): AudioNode {
  const old = known.get(element)
  if (old && old.context.state !== 'closed') return old
  const context = pageAudio()
  if (!context) throw new HearingError('closed')
  try {
    const node = context.createMediaElementSource(element)
    known.set(element, node)
    node.connect(context.destination)
    let release = () => {}
    const rest = () => {
      release()
      release = () => {}
    }
    const play = () => {
      rest()
      release = holdAudio()
    }
    element.addEventListener('play', play)
    for (const over of ['pause', 'ended', 'emptied']) element.addEventListener(over, rest)
    if (!element.paused) play()
    return node
  } catch {
    throw new HearingError('closed')
  }
}
