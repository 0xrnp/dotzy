import { useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import { DotPet } from '../dot-pet'
import { useDotzy } from '../look/provider'
import { SegmentedControl } from '../toggle'
import { DotBeat, type DotBeatView } from '.'

const BEAT = 60 / 112
const CHORDS = [
  [220, 261.6, 329.6],
  [174.6, 220, 261.6],
  [261.6, 329.6, 392],
  [196, 246.9, 293.7],
]
const TUNE = [659.3, 0, 523.3, 587.3, 0, 784, 659.3, 0]

/** Four bars, made by the browser itself: a drum, a hat, a bass, chords and a few high notes. */
function compose() {
  const seconds = 16 * BEAT
  const song = new OfflineAudioContext(1, Math.round(seconds * 44_100), 44_100)
  // Many tones that do not fit together are as good as noise, for the hat and the clap.
  const rush = [3170, 4210, 5530, 6890, 8470, 10_300, 12_100]
  const note = (type: OscillatorType, pitch: number, at: number, long: number, loud: number) => {
    const tone = new OscillatorNode(song, { type, frequency: pitch })
    const volume = new GainNode(song, { gain: 0 })
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(loud, at + 0.008)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + long)
    tone.connect(volume).connect(song.destination)
    tone.start(at)
    tone.stop(at + long)
    return tone
  }
  for (let beat = 0; beat < 16; beat++) {
    const at = beat * BEAT
    const chord = CHORDS[beat >> 2] ?? []
    note('sine', 140, at, 0.32, 0.6).frequency.exponentialRampToValueAtTime(45, at + 0.12)
    for (const pitch of rush) note('square', pitch, at + BEAT / 2, 0.06, 0.012)
    if (beat % 2) for (const pitch of rush) note('sawtooth', pitch / 3.3, at, 0.13, 0.03)
    for (const half of [0, 0.5])
      note('triangle', (chord[0] ?? 0) / 4, at + half * BEAT, 0.24, half ? 0.16 : 0.26)
    if (beat % 4 === 0) for (const pitch of chord) note('sawtooth', pitch, at, BEAT * 3.8, 0.035)
    const high = TUNE[beat % 8]
    if (high) note('triangle', high, at + (beat % 2) * BEAT * 0.5, 0.5, 0.12)
  }
  return song.startRendering()
}

function useSong() {
  const [out, setOut] = useState<AudioNode | null>(null)
  const [playing, setPlaying] = useState(false)
  const context = useRef<AudioContext | null>(null)
  useEffect(() => () => void context.current?.close(), [])
  const press = async () => {
    const made = context.current
    if (made) {
      setPlaying(!playing)
      return playing ? made.suspend() : made.resume()
    }
    const audio = new AudioContext()
    context.current = audio
    setPlaying(true)
    const volume = new GainNode(audio, { gain: 0.5 })
    const song = new AudioBufferSourceNode(audio, { buffer: await compose(), loop: true })
    song.connect(volume).connect(audio.destination)
    song.start()
    setOut(volume)
  }
  return { out, playing, press }
}

function DotBeatDemo() {
  const { out, playing, press } = useSong()
  const [view, setView] = useState<DotBeatView>('rings')
  const pet = useRef<HTMLSpanElement>(null)
  const { motion } = useDotzy()
  const nod = () => {
    if (motion === 'lively')
      pet.current?.animate([{ translate: '0 5px' }, { translate: '0' }], {
        duration: 240,
        easing: 'ease-out',
      })
  }
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 48, width: '100%' }}>
      <div>
        <DotBeat source={out} microphone file view={view} onBeat={nod} />
        <div style={{ display: 'flex', gap: 32, alignItems: 'end', marginTop: 16 }}>
          <Button onClick={press}>{playing ? 'Pause' : 'Play the song'}</Button>
          <span ref={pet} style={{ marginBottom: 14 }}>
            <DotPet kind="bird" name="Pip" />
          </span>
        </div>
      </div>
      <SegmentedControl
        label="view"
        options={[
          { value: 'rings', label: 'rings' },
          { value: 'bars', label: 'bars' },
          { value: 'sky', label: 'sky' },
        ]}
        value={view}
        onValueChange={setView}
      />
    </div>
  )
}

export default {
  title: 'DotBeat',
  order: 147,
  wide: true,
  note: 'Music as dots. It hears a player on your page, a microphone or a song from your computer, and finds the beat. Nothing is recorded and nothing is sent.',
  code: `const player = useRef(null)

<audio ref={player} src="/song.mp3" controls />
<DotBeat source={player} view="rings" onBeat={({ strength }) => nod(strength)} />`,
  Demo: DotBeatDemo,
} satisfies Demo
