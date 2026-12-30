import { useEffect, useState } from 'react'
import type { Demo } from '../../site/demo'
import { AudioPlayer, peaksOf } from '.'

const RATE = 16_000
const BELLS = [392, 523.3, 440, 587.3, 523.3, 659.3, 587.3, 784, 659.3, 523.3, 440, 392]

/** A WAV file that is made of numbers, so that the demo needs no network. */
function ring(notes: number[], beat: number) {
  const length = Math.round((notes.length + 1.5) * beat * RATE)
  const samples = new Int16Array(length)
  for (const [i, pitch] of notes.entries()) {
    const start = Math.round(i * beat * RATE)
    const loud = 0.16 + 0.16 * Math.sin((i / notes.length) * Math.PI)
    for (let at = start; at < length; at++) {
      const time = (at - start) / RATE
      const turn = 2 * Math.PI * pitch * time
      const bell =
        Math.sin(turn) +
        0.5 * Math.sin(turn * 2.76) * Math.exp(-time * 6) +
        0.3 * Math.sin(turn / 2)
      samples[at] = (samples[at] ?? 0) + 32_767 * loud * 0.5 * bell * Math.exp(-time * 2.6)
    }
  }
  const head = new DataView(new ArrayBuffer(44))
  const write = (at: number, text: string) => {
    for (let i = 0; i < text.length; i++) head.setUint8(at + i, text.charCodeAt(i))
  }
  write(0, 'RIFF')
  head.setUint32(4, 36 + samples.byteLength, true)
  write(8, 'WAVEfmt ')
  head.setUint32(16, 16, true)
  head.setUint16(20, 1, true)
  head.setUint16(22, 1, true)
  head.setUint32(24, RATE, true)
  head.setUint32(28, RATE * 2, true)
  head.setUint16(32, 2, true)
  head.setUint16(34, 16, true)
  write(36, 'data')
  head.setUint32(40, samples.byteLength, true)
  return new Blob([head, samples], { type: 'audio/wav' })
}

function useSound(notes: number[], beat: number) {
  const [sound, setSound] = useState<{ src: string; file: Blob }>()
  useEffect(() => {
    const file = ring(notes, beat)
    const src = URL.createObjectURL(file)
    setSound({ src, file })
    return () => URL.revokeObjectURL(src)
  }, [notes, beat])
  return sound
}

const NOTE = BELLS.slice(4, 9)

function AudioPlayerDemo() {
  const episode = useSound(BELLS, 0.9)
  const note = useSound(NOTE, 0.6)
  const [peaks, setPeaks] = useState<number[]>()
  // On your page these numbers come with the episode, worked out once when it was added.
  useEffect(() => {
    if (episode) peaksOf(episode.file).then(setPeaks, () => {})
  }, [episode])
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 40, width: '100%' }}>
      <AudioPlayer label="The bells of a small harbour" src={episode?.src} peaks={peaks} alone />
      <AudioPlayer label="Voice note" src={note?.src} alone />
    </div>
  )
}

export default {
  title: 'AudioPlayer',
  order: 81.8,
  note: 'An episode or a voice note. Its bar is the sound itself, if you give it the peaks. The file is loaded when somebody plays it.',
  code: `<AudioPlayer
  label="The bells of a small harbour"
  src="/bells.mp3"
  peaks={peaks}
  duration={742}
/>

// once, where the file is added
const peaks = await peaksOf(file)`,
  Demo: AudioPlayerDemo,
} satisfies Demo
