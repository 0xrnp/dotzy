import { useCallback, useEffect, useRef, useState } from 'react'

export type MicrophoneState =
  | 'off'
  | 'asking'
  | 'on'
  /** The visitor or the browser said no. */
  | 'refused'
  /** There is none, or this page cannot ask for one. */
  | 'missing'
  /** It is there and does not work, as when another program has it. */
  | 'broken'
  /** It was on, and then it was taken away. */
  | 'ended'

export interface Microphone {
  state: MicrophoneState
  stream: MediaStream | null
  start: () => void
  stop: () => void
}

/** Made for voices in a call, these would take the music out of the sound. */
const AS_IT_IS = { echoCancellation: false, noiseSuppression: false, autoGainControl: false }

const silence = (stream: MediaStream) => {
  for (const track of stream.getTracks()) track.stop()
}

function reasonOf(error: unknown): MicrophoneState {
  const name = error instanceof Error || error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'refused'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'missing'
  return 'broken'
}

/** Asks for the microphone only when `start` is called, and lets it go in every case. */
export function useMicrophone(): Microphone {
  const [now, setNow] = useState<Pick<Microphone, 'state' | 'stream'>>({
    state: 'off',
    stream: null,
  })
  /** Another object for each try, so that a late answer is known as late. */
  const tries = useRef<{ stream: MediaStream | null } | null>(null)

  const release = useCallback(() => {
    const mine = tries.current
    tries.current = null
    if (mine?.stream) silence(mine.stream)
  }, [])
  const stop = useCallback(() => {
    release()
    setNow({ state: 'off', stream: null })
  }, [release])
  // The page can hide this and show it again, and then nothing listens any more.
  useEffect(() => stop, [stop])

  const start = useCallback(() => {
    if (tries.current) return
    const devices = navigator.mediaDevices
    if (typeof devices?.getUserMedia !== 'function') {
      setNow({ state: 'missing', stream: null })
      return
    }
    const mine: { stream: MediaStream | null } = { stream: null }
    tries.current = mine
    setNow({ state: 'asking', stream: null })
    const ends = (state: MicrophoneState) => {
      if (tries.current !== mine) return
      release()
      setNow({ state, stream: null })
    }
    devices.getUserMedia({ audio: AS_IT_IS }).then(
      (stream) => {
        if (tries.current !== mine) return silence(stream)
        mine.stream = stream
        for (const track of stream.getTracks())
          track.addEventListener('ended', () => ends('ended'), { once: true })
        setNow({ state: 'on', stream })
      },
      (error) => ends(reasonOf(error)),
    )
  }, [release])

  return { ...now, start, stop }
}
