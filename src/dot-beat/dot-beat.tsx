import { type ComponentPropsWithoutRef, type RefObject, useEffect, useRef, useState } from 'react'
import { Button } from '../button'
import { Turn } from '../dot-morph/turn'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import type { Beat, Ear } from './ear'
import { follow, type Heard, type HearingState } from './follow'
import { useMicrophone } from './microphone'
import { useOffScreen } from './off-screen'
import { useSongFile } from './song-file'
import { BeatStage, type DotBeatView } from './stage'
import './dot-beat.css'

export type { DotBeatView }
export type DotBeatBeat = Beat
export type DotBeatSource = Heard | RefObject<HTMLMediaElement | null>

export interface DotBeatLabels {
  microphone: string
  stopMicrophone: string
  /** Takes the question for the microphone back. */
  cancel: string
  file: string
  play: string
  pause: string
  /** Names the button that stops the movement. */
  still: string
  /** Names the same button once it has stopped. */
  move: string
  asking: string
  listening: string
  /** While a song of the visitor plays or waits. */
  song: (name: string) => string
  tempo: (beats: string) => string
  /** The browser lets nothing sound before a press. */
  waiting: string
  silent: string
  elsewhere: string
  /** The player of the page went on to a song from another site, and nobody hears that. */
  silenced: string
  closed: string
  ended: string
  refused: string
  missing: string
  broken: string
  brokenFile: string
}

const LABELS: DotBeatLabels = {
  microphone: 'Use the microphone',
  stopMicrophone: 'Stop listening',
  cancel: 'Cancel',
  file: 'Choose a song',
  play: 'Play',
  pause: 'Pause',
  still: 'Stop the moving dots',
  move: 'Let the dots move',
  asking: 'Allow the microphone in your browser',
  listening: 'Listening',
  song: (name) => name,
  tempo: (beats) => `about ${beats} beats a minute`,
  waiting: 'Press anywhere to begin',
  silent: 'Nothing heard yet',
  elsewhere: 'This sound comes from another site, which does not let the dots hear it',
  silenced: 'This song comes from another site, and is silent here',
  closed: 'The dots cannot hear this sound',
  ended: 'The microphone is off',
  refused: 'No microphone. Allow it for this site, then try again',
  missing: 'There is no microphone here',
  broken: 'The microphone does not answer. Another program may be using it',
  brokenFile: 'That file cannot be played here. Try another one',
}

export interface DotBeatProps extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'color'> {
  /** Names the picture for those who do not see it. */
  label?: string | undefined
  /**
   * What it hears: an `<audio>` or `<video>` element or a ref to one, a `MediaStream`, or an
   * `AudioNode`. The player of the page goes on sounding, also when this is gone. Nothing is
   * recorded, and nothing is sent.
   *
   * A player whose songs come from another site needs `crossorigin="anonymous"`, and that site has
   * to allow it. Without it a player that was heard once is silent for such a song, for everybody.
   */
  source?: DotBeatSource | null | undefined
  /**
   * `rings` is a round body that beats, `bars` are the tones from low to high, and `sky` is a land
   * that runs towards you.
   */
  view?: DotBeatView | undefined
  /** A button that listens to the microphone. It is there when no `source` is given. */
  microphone?: boolean | undefined
  /** A button that plays a song from the visitor's computer. It is there when no `source` is given. */
  file?: boolean | undefined
  /** The colour of what sounds: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  /**
   * Called at each beat while the dots can be seen, with its strength and the tempo. That is found
   * from 54 to 212 beats a minute, and a slow song with notes between its beats can count as twice
   * as fast.
   */
  onBeat?: ((beat: DotBeatBeat) => void) | undefined
  labels?: Partial<DotBeatLabels> | undefined
}

const TROUBLES = new Set([
  'elsewhere',
  'silenced',
  'closed',
  'refused',
  'missing',
  'broken',
  'brokenFile',
])
/** Milliseconds that a tempo stays at the least, or nobody could read it. */
const READS = 1500
/** Milliseconds without a beat after which there is no tempo any more. */
const FORGETS = 2500

const heardOf = (source: DotBeatSource | null | undefined): Heard | null =>
  typeof source !== 'object' || !source ? null : 'current' in source ? source.current : source

/** Music as dots. It hears a player, a microphone or a song of the visitor, and finds the beat. */
export function DotBeat({
  label = 'The music, as moving dots',
  source,
  view = 'rings',
  microphone = !source,
  file = !source,
  color = 'live',
  onBeat,
  labels,
  className,
  ...rest
}: DotBeatProps) {
  const words = { ...LABELS, ...labels }
  const { motion, revision } = useDotzy()
  const locale = useLocale()
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const stage = useRef<BeatStage | null>(null)
  const ear = useRef<Ear | null>(null)
  const [given, setGiven] = useState<Heard | null>(null)
  const [hearing, setHearing] = useState<HearingState>('idle')
  const [tempo, setTempo] = useState<number | null>(null)
  const [still, setStill] = useState(false)
  const mic = useMicrophone()
  const { song, choose, play, close } = useSongFile()

  // Nothing listens or plays that has no button to stop it.
  const { state: asked, stop: letGo } = mic
  useEffect(() => {
    if (!microphone && asked !== 'off') letGo()
  }, [microphone, asked, letGo])
  useEffect(() => {
    if (!file && song.player) close()
  }, [file, song.player, close])
  const root = useRef<HTMLDivElement>(null)
  useOffScreen(root, () => {
    if (asked !== 'off') letGo()
    song.player?.pause()
  })

  const told = useRef(0)
  const forgets = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  useEffect(() => () => clearTimeout(forgets.current), [])
  const beats = useRef((_: Beat) => {})
  beats.current = (beat) => {
    onBeat?.(beat)
    clearTimeout(forgets.current)
    forgets.current = setTimeout(() => setTempo(null), FORGETS)
    const next = beat.tempo === null ? null : Math.round(beat.tempo)
    const now = performance.now()
    if (next === tempo || now - told.current < READS) return
    told.current = now
    setTempo(next)
  }

  const first = useRef({ view, color, motion })
  useEffect(() => {
    if (!box.current || !canvas.current) return
    const made = new BeatStage(box.current, canvas.current, {
      ...first.current,
      onBeat: (beat) => beats.current(beat),
    })
    made.listen(ear.current)
    stage.current = made
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [])
  useEffect(() => stage.current?.show(view, color), [view, color])
  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])
  useEffect(() => stage.current?.hold(still), [still])

  // A ref has its element only now, and can have another one after any render.
  useEffect(() => setGiven(heardOf(source)))

  // What the visitor chose last comes before what the page plays.
  const heard = song.player ?? mic.stream ?? given
  useEffect(() => {
    if (!heard) return
    const stop = follow(heard, (state, next) => {
      ear.current = next
      stage.current?.listen(next)
      setHearing(state)
      if (state !== 'hearing') setTempo(null)
    })
    return () => {
      stop()
      ear.current = null
      stage.current?.listen(null)
      setHearing('idle')
      setTempo(null)
    }
  }, [heard])

  const listens = mic.state === 'on' || mic.state === 'asking'
  const sounds = hearing === 'hearing' || hearing === 'silent'
  // The first that has something to say.
  const said = song.broken
    ? 'brokenFile'
    : mic.state !== 'off' && mic.state !== 'on'
      ? mic.state
      : hearing === 'hearing' || hearing === 'idle'
        ? null
        : hearing
  const plain = song.player ? words.song(song.name) : sounds ? words.listening : null
  const offers = microphone || file
  const beat =
    hearing === 'hearing' && tempo !== null
      ? words.tempo(new Intl.NumberFormat(locale).format(tempo))
      : null

  return (
    <div {...rest} ref={root} className={className ? `dz-dot-beat ${className}` : 'dz-dot-beat'}>
      <div
        ref={box}
        className="dz-dot-beat-view"
        onPointerDown={(event) => {
          if (event.target === canvas.current) stage.current?.poke()
        }}
      >
        <canvas ref={canvas} role="img" aria-label={label} />
        {sounds && motion === 'lively' ? (
          <Turn
            paused={still}
            label={still ? words.move : words.still}
            onPress={() => setStill(!still)}
          />
        ) : null}
      </div>
      {offers || said ? (
        <div className="dz-dot-beat-foot">
          {microphone ? (
            <Button
              variant="quiet"
              onClick={() => {
                if (listens) return mic.stop()
                close()
                mic.start()
              }}
            >
              {mic.state === 'on'
                ? words.stopMicrophone
                : mic.state === 'asking'
                  ? words.cancel
                  : words.microphone}
            </Button>
          ) : null}
          {song.player && !song.broken ? (
            <Button
              variant="quiet"
              onClick={() => {
                if (!song.player) return
                if (song.playing) song.player.pause()
                else play(song.player)
              }}
            >
              {song.playing ? words.pause : words.play}
            </Button>
          ) : null}
          {file ? (
            <>
              <Button variant="quiet" onClick={() => input.current?.click()}>
                {words.file}
              </Button>
              <input
                ref={input}
                type="file"
                accept="audio/*,video/*"
                hidden
                onChange={(event) => {
                  const [chosen] = event.target.files ?? []
                  // The same file can be chosen once more.
                  event.target.value = ''
                  if (!chosen) return
                  mic.stop()
                  choose(chosen)
                }}
              />
            </>
          ) : null}
          <p className="dz-dot-beat-said" data-trouble={(said && TROUBLES.has(said)) || undefined}>
            <span role="status">{said ? words[said] : plain}</span>
            {beat ? <span className="dz-dot-beat-tempo">{beat}</span> : null}
          </p>
        </div>
      ) : beat ? (
        <span className="dz-hidden">{beat}</span>
      ) : null}
    </div>
  )
}
