import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { VoiceInput, type VoiceState } from '.'

/** Someone who speaks in words, with a breath now and then. No microphone is needed to see it. */
const pretend = () => {
  const t = performance.now() / 1000
  const syllable = 0.5 + 0.5 * Math.sin(t * 17 + 2 * Math.sin(t * 3.1))
  const stress = 0.45 + 0.4 * Math.sin(t * 4.3) * Math.sin(t * 1.7)
  const speaks = Math.sin(t * 1.3) > -0.75
  return speaks ? 0.08 + syllable * stress : 0.02
}

function Pretend() {
  const [state, setState] = useState<VoiceState>('idle')
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (state !== 'thinking') return
    const timer = setTimeout(() => {
      setSaid('Which of my plants need water today?')
      setState('idle')
    }, 1800)
    return () => clearTimeout(timer)
  }, [state])
  return (
    <div>
      <VoiceInput
        state={state}
        level={pretend}
        onStart={() => setState('listening')}
        onStop={() => setState('thinking')}
      />
      <p style={{ margin: 0, minHeight: '1.55em' }}>{said}</p>
    </div>
  )
}

function Real() {
  const [stream, setStream] = useState<MediaStream | null>(null)
  const held = useRef<MediaStream | null>(null)
  const stop = () => {
    for (const track of held.current?.getTracks() ?? []) track.stop()
    held.current = null
    setStream(null)
  }
  // biome-ignore lint/correctness/useExhaustiveDependencies: only when the demo leaves the page
  useEffect(() => stop, [])
  return (
    <VoiceInput
      labels={{ start: 'Speak, with your microphone' }}
      state={stream ? 'listening' : 'idle'}
      stream={stream}
      onStart={async ({ signal }) => {
        const answer = await navigator.mediaDevices.getUserMedia({ audio: true })
        held.current = answer
        if (signal.aborted) stop()
        else setStream(answer)
      }}
      onStop={stop}
    />
  )
}

const states: VoiceState[] = ['idle', 'asking', 'listening', 'thinking', 'refused']

function VoiceInputDemo() {
  const [at, setAt] = useState(4)
  const state = states[at % states.length] ?? 'idle'
  return (
    <div style={{ display: 'grid', gap: 20, width: '100%', minWidth: 0 }}>
      <Pretend />
      <Real />
      <VoiceInput state={state} level={pretend} />
      <div>
        <Button variant="quiet" onClick={() => setAt(at + 1)}>
          next state
        </Button>
      </div>
      <VoiceInput disabled labels={{ start: 'Not while the answer is written' }} />
    </div>
  )
}

export default {
  title: 'VoiceInput',
  order: 105.7,
  note: 'A button that listens. The wire bends with the voice, and nothing is recorded by it.',
  code: `<VoiceInput
  state={stream ? 'listening' : 'idle'}
  stream={stream}
  onStart={async () => setStream(await openMicrophone())}
  onStop={send}
/>`,
  Demo: VoiceInputDemo,
} satisfies Demo
