import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

const NOTHING = {
  playing: false,
  /** It should sound, and has nothing to play yet. */
  waits: false,
  ended: false,
  failed: false,
  time: 0,
  /** Not a number until it is known, and endless for a live stream. */
  duration: Number.NaN,
  muted: false,
  speed: 1,
}

const EVENTS = [
  'play',
  'playing',
  'pause',
  'waiting',
  'canplay',
  'loadedmetadata',
  'durationchange',
  'timeupdate',
  'seeking',
  'seeked',
  'ended',
  'emptied',
  'error',
  'ratechange',
  'volumechange',
] as const

/** The `readyState` from which it can go on. */
const ENOUGH = 3
/** Milliseconds before a wait is worth a word. Most sounds begin sooner. */
const PATIENCE = 200

/** Firefox fails for some files when it is sent to the very end, so stop this many seconds before. */
const SHORT = 0.01
const go = (audio: HTMLAudioElement, time: number) => {
  audio.currentTime = Math.min(time, Math.max(0, audio.duration - SHORT))
}

/** Those that let no other sound beside them. */
const alones = new Set<HTMLAudioElement>()

/** What an `<audio>` does now, and what can be done with it. The element itself knows best. */
export function useAudio(
  ref: RefObject<HTMLAudioElement | null>,
  { src, speed, alone }: { src: string | undefined; speed: number; alone: boolean },
) {
  const [now, setNow] = useState(NOTHING)
  const [slow, setSlow] = useState(false)
  /** A place that was asked for before there was a sound to go to. */
  const wanted = useRef<number | null>(null)

  const look = useCallback(() => {
    const audio = ref.current
    if (!audio) return
    const failed = audio.error !== null
    // Safari can say for a moment that it plays and is over.
    const playing = !audio.paused && !audio.ended && !failed
    setNow({
      playing,
      waits: playing && audio.readyState < ENOUGH,
      ended: audio.ended,
      failed,
      time: wanted.current ?? audio.currentTime,
      duration: audio.duration,
      muted: audio.muted,
      speed: audio.playbackRate,
    })
  }, [ref])

  useEffect(() => {
    const audio = ref.current
    if (!audio) return
    const arrive = () => {
      if (wanted.current === null) return
      go(audio, wanted.current)
      wanted.current = null
    }
    audio.addEventListener('loadedmetadata', arrive)
    for (const event of EVENTS) audio.addEventListener(event, look)
    // It may have failed, or play already, before scripts ran.
    look()
    return () => {
      audio.removeEventListener('loadedmetadata', arrive)
      for (const event of EVENTS) audio.removeEventListener(event, look)
    }
  }, [ref, look])

  const known = useRef(src)
  useEffect(() => {
    // Another sound begins at its start.
    if (known.current !== src) wanted.current = null
    // Without an address the browser plays the old sound on, and the button that stops it is off.
    if (known.current && !src) ref.current?.load()
    known.current = src
    look()
  }, [ref, src, look])

  const setSpeed = useCallback(
    (speed: number) => {
      const audio = ref.current
      if (!audio) return
      // The browser refuses others. The default is what it goes back to for the next sound.
      audio.defaultPlaybackRate = Math.min(4, Math.max(0.25, speed)) || 1
      audio.playbackRate = audio.defaultPlaybackRate
    },
    [ref],
  )
  useEffect(() => setSpeed(speed), [speed, setSpeed])

  useEffect(() => {
    const audio = ref.current
    if (!audio || !alone) return
    const begin = () => {
      for (const other of alones) if (other !== audio) other.pause()
    }
    alones.add(audio)
    audio.addEventListener('play', begin)
    return () => {
      alones.delete(audio)
      audio.removeEventListener('play', begin)
    }
  }, [ref, alone])

  useEffect(() => {
    if (!now.waits) return setSlow(false)
    const timer = setTimeout(() => setSlow(true), PATIENCE)
    return () => clearTimeout(timer)
  }, [now.waits])

  const seek = (time: number) => {
    const audio = ref.current
    if (!audio) return
    if (audio.readyState === 0 || audio.error) wanted.current = time
    else go(audio, time)
    look()
  }
  const play = () => {
    const audio = ref.current
    if (!audio) return
    if (audio.error) {
      const { time } = now
      audio.load()
      wanted.current = time > 0 ? time : null
    }
    // Nothing is left to hear there.
    else if (audio.currentTime >= audio.duration - 2 * SHORT) audio.currentTime = 0
    // What goes wrong is told by the element. A pause before it began is no trouble at all.
    audio.play().catch(look)
    look()
  }

  return { ...now, loading: now.waits && slow, seek, play, setSpeed }
}
