import {
  HearingError,
  type HearingTrouble,
  hearElement,
  holdAudio,
  isElsewhere,
  isTaken,
  pageAudio,
} from './audio'
import { Ear } from './ear'

export type Heard = HTMLMediaElement | MediaStream | AudioNode

export type HearingState =
  /** Nothing plays now. */
  | 'idle'
  /** The browser lets nothing sound before somebody presses something. */
  | 'waiting'
  | 'hearing'
  /** It should sound, and does not. */
  | 'silent'
  | 'ended'
  | HearingTrouble

type Tell = (state: HearingState, ear: Ear | null) => void

/** Milliseconds between two looks, and how many of them without a sound are worth a word. */
const LOOK = 1000
const PATIENCE = 4

const isElement = (heard: Heard): heard is HTMLMediaElement => heard instanceof HTMLMediaElement
const isNode = (heard: Heard): heard is AudioNode => 'context' in heard
const isStream = (heard: Heard): heard is MediaStream => 'getTracks' in heard

/** Hears something until the returned function is called, and tells how that goes. */
export function follow(heard: Heard, tell: Tell): () => void {
  let ear: Ear | null = null
  let state: HearingState = 'idle'
  let quiet = 0
  const say = (next: HearingState) => {
    if (next === 'hearing') quiet = 0
    state = next
    tell(next, ear)
  }
  const shut = (next: HearingState) => {
    ear?.close()
    ear = null
    if (state !== next) say(next)
  }

  if (!isElement(heard) && !isNode(heard) && !isStream(heard)) {
    say('closed')
    return () => {}
  }

  let release: (() => void) | null = null
  let source: AudioNode | null = null
  let context: BaseAudioContext | null = null
  const change = () => {
    if (context?.state === 'running') return begin()
    if (!ear) return
    // The page put its own audio to sleep, or a phone did it for a call.
    if (isNode(heard)) return shut('idle')
    release?.()
    release = holdAudio()
    shut('waiting')
  }
  const sounds = () => !isElement(heard) || !heard.paused
  const begin = () => {
    if (!sounds()) return
    try {
      // Also one that is heard, because the next song can come from anywhere.
      if (isElement(heard) && isElsewhere(heard))
        throw new HearingError(isTaken(heard) ? 'silenced' : 'elsewhere')
      if (ear) return
      if (!context) {
        // Only now, because a browser complains about one that is made before there is a sound.
        context = isNode(heard) ? heard.context : pageAudio()
        if (!context) throw new HearingError('closed')
        context.addEventListener('statechange', change)
      }
      if (!isNode(heard)) release ??= holdAudio()
      // An element that is taken while nothing may sound would fall silent on the page.
      if (context.state !== 'running') return say('waiting')
      if (isElement(heard)) source = hearElement(heard)
      else if (isNode(heard)) source = heard
      else source ??= pageAudio()?.createMediaStreamSource(heard) ?? null
      if (!source) throw new HearingError('closed')
      ear = new Ear(source)
      say('hearing')
    } catch (error) {
      shut(error instanceof HearingError ? error.why : 'closed')
    }
  }
  const rest = () => {
    release?.()
    release = null
    shut('idle')
  }
  const end = () => shut('ended')

  if (isElement(heard)) {
    heard.addEventListener('playing', begin)
    heard.addEventListener('play', begin)
    for (const over of ['pause', 'ended', 'emptied']) heard.addEventListener(over, rest)
  } else if (!isNode(heard))
    for (const track of heard.getTracks()) track.addEventListener('ended', end)

  const timer = setInterval(() => {
    // A page that stops a track itself is told nothing by the browser.
    if (!isNode(heard) && !isElement(heard) && !heard.active && state !== 'ended') return end()
    // An instrument that waits for its next note is not in trouble.
    if (!ear?.isAwake || isNode(heard)) return
    if (ear.volume() > 0) {
      if (state === 'silent') say('hearing')
      quiet = 0
    } else if (isElement(heard) && (heard.muted || heard.volume === 0)) quiet = 0
    else if (++quiet === PATIENCE && state === 'hearing') say('silent')
  }, LOOK)
  begin()

  return () => {
    clearInterval(timer)
    context?.removeEventListener('statechange', change)
    if (isElement(heard)) {
      heard.removeEventListener('playing', begin)
      heard.removeEventListener('play', begin)
      for (const over of ['pause', 'ended', 'emptied']) heard.removeEventListener(over, rest)
    } else if (!isNode(heard)) {
      for (const track of heard.getTracks()) track.removeEventListener('ended', end)
      source?.disconnect()
    }
    ear?.close()
    ear = null
    release?.()
  }
}
