import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  memo,
  type PointerEvent,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { type MicrophoneState, useMicrophone } from '../dot-beat/microphone'
import { useOffScreen } from '../dot-beat/off-screen'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { SegmentedControl } from '../toggle'
import { VoiceInput } from '../voice-input'
import { Listener } from './listen'
import { isSound, type Playing, stopTunes, TunePlayer, type TuneSound } from './play'
import { TuneStage } from './stage'
import {
  countSteps,
  covers,
  nameInEnglish,
  noteAt,
  put,
  readTune,
  sameNote,
  scaleNotes,
  type TuneNote,
  type TuneScale,
  within,
  withRest,
} from './tune'
import { findTones, writeDown } from './write-down'
import './dot-tune.css'

export type { TuneNote, TuneScale, TuneSound }

export interface DotTuneLabels {
  play: string
  stop: string
  hum: string
  /** Ends the humming before it ends by itself. */
  done: string
  cancel: string
  clear: string
  undo: string
  sound: string
  soft: string
  bell: string
  string: string
  /** A note, such as "C 4" for 60. */
  note: (note: number) => string
  /** A place on the board. `held` is where a note that began before still sounds. */
  place: (note: string, step: number, held: boolean) => string
  /** Said after a change of length. */
  length: (note: string, steps: number) => string
  /** Said when what was hummed is on the board. */
  written: (notes: number) => string
  /** Said after an undo. */
  undone: (notes: number) => string
  /** How to change the tune with a keyboard. */
  keys: string
  asking: string
  listening: string
  silent: string
  nothing: string
  refused: string
  missing: string
  broken: string
  ended: string
}

const LABELS: DotTuneLabels = {
  play: 'Play',
  stop: 'Stop',
  hum: 'Hum a tune',
  done: 'That is my tune',
  cancel: 'Cancel',
  clear: 'Clear',
  undo: 'Undo',
  sound: 'Sound',
  soft: 'soft',
  bell: 'bell',
  string: 'string',
  note: nameInEnglish,
  place: (note, step, held) => `${note}, step ${step}${held ? ', held' : ''}`,
  length: (note, steps) => `${note}, ${steps} ${steps === 1 ? 'step' : 'steps'} long`,
  written: (notes) => `${notes} ${notes === 1 ? 'note' : 'notes'} written down`,
  undone: (notes) => `Taken back. ${notes} ${notes === 1 ? 'note' : 'notes'} on the board`,
  keys: 'Arrow keys go over the board and Enter adds or removes a note. Shift and an arrow key move it, plus and minus change its length, and Ctrl or Cmd with Z takes a change back.',
  asking: 'Allow the microphone in your browser',
  listening: 'Listening. Hum or whistle, one note after another',
  silent: 'Nothing heard yet. Is this the right microphone?',
  nothing: 'No tune heard. Hum a little louder, one note after another',
  refused: 'No microphone. Allow it for this site, then try again',
  missing: 'There is no microphone here',
  broken: 'The microphone does not answer. Another program may be using it',
  ended: 'The microphone is off',
}

export interface DotTuneProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'color' | 'defaultValue'> {
  /** Names the board. */
  label?: string | undefined
  /**
   * The notes, when the page keeps them. Each has a `step`, a `note` as in MIDI, and a `length`.
   * Those that are beside the board stay in the tune, and do not sound.
   */
  value?: readonly TuneNote[] | undefined
  /** The notes at the start. A small tune when left out. */
  defaultValue?: readonly TuneNote[] | undefined
  /** Called with all notes after every change. */
  onValueChange?: ((value: TuneNote[]) => void) | undefined
  /** Steps from left to right, from 4 to 64. Two of them are a beat. */
  steps?: number | undefined
  /** Beats in a minute, when the page keeps them. */
  tempo?: number | undefined
  /** Beats in a minute at the start. A hummed tune brings its own. */
  defaultTempo?: number | undefined
  onTempoChange?: ((tempo: number) => void) | undefined
  /** Which notes are on the board. `pentatonic` has five that go well in any order. */
  scale?: TuneScale | undefined
  /** The lowest note of the board and the home of the scale: 60 is the C in the middle. */
  home?: number | undefined
  /** What it sounds like, when the page keeps it. */
  sound?: TuneSound | undefined
  defaultSound?: TuneSound | undefined
  onSoundChange?: ((sound: TuneSound) => void) | undefined
  /** Plays soft chords under the tune, that it finds by itself. */
  chords?: boolean | undefined
  /** Plays again and again until somebody stops it. */
  loop?: boolean | undefined
  /** From 0 to 1. Also 1 is not loud. */
  volume?: number | undefined
  /** Offers to listen. Nothing is recorded or sent: only the notes stay. */
  microphone?: boolean | undefined
  /** Colour of what sounds: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
  labels?: Partial<DotTuneLabels> | undefined
}

const FIRST: readonly TuneNote[] = [
  { step: 0, note: 67, length: 2 },
  { step: 2, note: 69, length: 1 },
  { step: 3, note: 72, length: 2 },
  { step: 5, note: 69, length: 1 },
  { step: 6, note: 64, length: 2 },
  { step: 8, note: 62, length: 1 },
  { step: 9, note: 64, length: 1 },
  { step: 10, note: 67, length: 2 },
  { step: 12, note: 74, length: 1 },
  { step: 13, note: 72, length: 1 },
  { step: 14, note: 69, length: 2 },
]
const SOUNDS = ['soft', 'bell', 'string'] as const
/** Seconds of a step at the most while somebody hums. */
const SLOWEST = 0.5
/** Changes that can be taken back. */
const MOST_UNDOS = 100
/** Of the last cell of a note, the part that pulls it longer and does not move it. */
const GRIP = 0.36

/** The tune before a change, and the tempo where that was another one too. */
interface Before {
  tune: readonly TuneNote[]
  tempo: number | null
}
interface Place {
  step: number
  note: number
}
interface Drag {
  pointer: number
  kind: 'move' | 'length'
  /** The tune at the start, for a drag that is broken off. */
  start: readonly TuneNote[]
  /** The same without the note, so that nothing is lost on the way. */
  before: readonly TuneNote[]
  note: TuneNote
  from: Place
  now: TuneNote
  /** Whether it is a change already that can be taken back. */
  counts: boolean
  /** What it is on the board now. Another tune there is not from here, and ends the drag. */
  sent: readonly TuneNote[]
}

const same = (a: readonly TuneNote[], b: readonly TuneNote[]) =>
  a.length === b.length && a.every((one, i) => sameNote(one, b[i] ?? one))

const MOVES: Partial<Record<string, readonly [steps: number, rows: number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}

/** Hum a tune, and it writes it down in dots and plays its own version. */
export function DotTune({
  label = 'Tune',
  value,
  defaultValue = FIRST,
  onValueChange,
  steps: givenSteps = 16,
  tempo: givenTempo,
  defaultTempo = 100,
  onTempoChange,
  scale = 'pentatonic',
  home: givenHome = 60,
  sound: givenSound,
  defaultSound = 'soft',
  onSoundChange,
  chords = true,
  loop = false,
  volume = 0.7,
  microphone = true,
  color = 'live',
  labels,
  className,
  onKeyDown: onKeyDownOutside,
  ...rest
}: DotTuneProps) {
  const words = { ...LABELS, ...labels }
  const { motion, revision } = useDotzy()
  const steps = countSteps(givenSteps)
  const home = Math.round(within(givenHome, 36, 84, 60))
  const [own, setOwn] = useState(defaultValue)
  const [ownTempo, setTempo] = useState(defaultTempo)
  const [ownSound, setSound] = useState(defaultSound)
  const tempo = within(givenTempo ?? ownTempo, 30, 300, 100)
  const asked = givenSound ?? ownSound
  const sound = isSound(asked) ? asked : 'soft'
  const given = value === undefined ? own : value
  const tune = useMemo(() => readTune(given, steps), [given, steps])
  const whole = useMemo(() => withRest(tune, given, steps), [tune, given, steps])

  // A note that is not in the scale gets a row as well, which stays until the scale is another one.
  const key = `${scale} ${home}`
  const [extra, setExtra] = useState<{ key: string; notes: readonly number[] }>({ key, notes: [] })
  const known = extra.key === key ? extra.notes : []
  const strange = tune.map(({ note }) => note).filter((note) => !known.includes(note))
  const inScale = useMemo(() => scaleNotes(scale, home), [scale, home])
  const missing = [...new Set(strange)].filter((note) => !inScale.includes(note))
  if (missing.length > 0 || extra.key !== key) setExtra({ key, notes: [...known, ...missing] })
  const all = [...new Set([...inScale, ...known, ...missing])].sort((a, b) => b - a).join()
  const rows = useMemo(() => all.split(',').map(Number), [all])

  const [playing, setPlaying] = useState(false)
  const [said, setSaid] = useState('')
  const [nothing, setNothing] = useState(false)
  const [undos, setUndos] = useState(0)
  const [at, setAt] = useState<Place | null>(null)
  /** What was hummed last, until the dots of its line are in the notes. */
  const [landed, setLanded] = useState<{ heard: Listener; from: readonly number[] } | null>(null)
  const id = useId()
  const grid = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<TuneStage | null>(null)
  const player = useRef<TunePlayer | null>(null)
  const listener = useRef<Listener | null>(null)
  const drag = useRef<Drag | null>(null)
  /** The click after a press that already did something. */
  const spent = useRef(false)
  const mic = useMicrophone()

  const scene = { tune, rows, steps, home, color }
  const now = useRef({ scene, motion, playing: {} as Playing, rows, tune })
  now.current = {
    scene,
    motion,
    rows,
    tune,
    playing: {
      tune,
      steps,
      pace: 30 / tempo,
      sound,
      chords,
      scale,
      home,
      loop,
      volume: within(volume, 0, 1, 0.7),
    },
  }

  useEffect(() => {
    if (!grid.current || !canvas.current) return
    const { scene, motion } = now.current
    const played = new TunePlayer(() => now.current.playing, {
      end: () => {
        setPlaying(false)
        made.wake()
      },
      step: (_, notes) => made.strike(notes),
    })
    const made = new TuneStage(grid.current, canvas.current, scene, motion, played)
    stage.current = made
    player.current = played
    return () => {
      played.stop()
      made.destroy()
      stage.current = null
      player.current = null
    }
  }, [])
  // After every render, because the stage itself finds out what is different.
  useEffect(() => stage.current?.show(scene))
  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])

  /** What it is after the last change, which may not be drawn yet. */
  const latest = useRef(tune)
  latest.current = tune
  /** The same with the notes that are not on the board. */
  const full = useRef<readonly TuneNote[]>(whole)
  full.current = whole
  const before = useRef<Before[]>([])
  const send = (next: readonly TuneNote[]) => {
    full.current = next
    latest.current = readTune(next, steps)
    ours.current.sent = next
    setNothing(false)
    setSaid('')
    setLanded(null)
    setOwn(next)
    onValueChange?.([...next])
  }
  /** `goesOn` is for the next part of a change that can be taken back as a whole. */
  const change = (next: TuneNote[], { goesOn = false, oldTempo = null as number | null } = {}) => {
    if (!goesOn) {
      before.current = [
        ...before.current.slice(1 - MOST_UNDOS),
        { tune: full.current, tempo: oldTempo },
      ]
      setUndos(before.current.length)
    }
    send(withRest(next, full.current, steps))
  }
  const takeBack = () => {
    const last = before.current.pop()
    if (!last) return
    setUndos(before.current.length)
    send(last.tune)
    if (last.tempo === null) return
    setTempo(last.tempo)
    onTempoChange?.(last.tempo)
  }
  const undo = () => {
    drag.current = null
    takeBack()
    setSaid(words.undone(latest.current.length))
  }
  // Another tune that did not come from here has nothing to do with the changes of the old one.
  const ours = useRef<Record<'seen' | 'sent', readonly TuneNote[]>>({ seen: whole, sent: whole })
  useEffect(() => {
    const { seen, sent } = ours.current
    ours.current.seen = whole
    if (same(whole, seen) || same(whole, sent)) return
    before.current = []
    setUndos(0)
  }, [whole])

  const start = () => {
    if (!player.current?.start()) return
    setPlaying(true)
    stage.current?.begin()
  }

  const write = useRef(() => {})
  write.current = () => {
    const heard = listener.current
    if (!heard) return
    listener.current = null
    heard.stop()
    stage.current?.listen(null)
    mic.stop()
    const low = [...rows].reverse()
    const { notes, step, from } = writeDown(findTones(heard.line), {
      steps,
      usual: 30 / tempo,
      scale,
      home,
      rows: low,
    })
    if (notes.length === 0) {
      setNothing(true)
      return
    }
    change(notes, { oldTempo: tempo })
    setSaid(words.written(notes.length))
    const sung = Math.round(30 / step)
    setTempo(sung)
    onTempoChange?.(sung)
    setLanded({ heard, from })
  }
  const begin = useRef(start)
  begin.current = start
  useEffect(() => {
    if (!landed) return
    stage.current?.gather(landed.heard, landed.from)
    // Its own version, as soon as the dots are where they belong.
    const timer = setTimeout(() => {
      if (!player.current?.plays) begin.current()
    }, 900)
    return () => {
      clearTimeout(timer)
      setLanded((now) => (now === landed ? null : now))
    }
  }, [landed])

  const { state: micState, stream, stop: letGo } = mic
  // Nothing listens or plays that has no button to stop it.
  useEffect(() => {
    if (!microphone && micState !== 'off') letGo()
  }, [microphone, micState, letGo])
  const root = useRef<HTMLDivElement>(null)
  useOffScreen(root, () => {
    if (micState !== 'off') letGo()
    setLanded(null)
    player.current?.stop()
  })
  useEffect(() => {
    if (!stream) return
    try {
      const made = new Listener(stream, steps * SLOWEST, () => write.current())
      listener.current = made
      stage.current?.listen(made)
      return () => {
        made.stop()
        if (listener.current === made) listener.current = null
        stage.current?.listen(null)
      }
    } catch {
      // A stream without sound. Nobody would close it otherwise.
      letGo()
      setNothing(true)
    }
  }, [stream, steps, letGo])

  const placeOf = ({ clientX, clientY }: { clientX: number; clientY: number }) => {
    const box = canvas.current?.getBoundingClientRect()
    if (!box || box.width === 0 || box.height === 0) return null
    const x = ((clientX - box.left) / box.width) * steps
    const row = Math.floor(((clientY - box.top) / box.height) * rows.length)
    const step = Math.max(0, Math.min(steps - 1, Math.floor(x)))
    return { x, step, note: rows[Math.max(0, Math.min(rows.length - 1, row))] ?? home }
  }

  const add = ({ step, note }: Place) => {
    const next = { step, note, length: 1 }
    change(put(latest.current, null, next))
    player.current?.sample(note)
    return next
  }

  const down = (event: PointerEvent<HTMLElement>) => {
    spent.current = false
    drag.current = null
    if (event.button !== 0 || !event.isPrimary) return
    const place = placeOf(event)
    if (!place) return
    setAt(place)
    const start = latest.current
    const hit = noteAt(start, place.step, place.note)
    if (!hit) {
      // A finger may want to scroll. It adds with a tap, which is a click.
      if (event.pointerType === 'touch') return
      const note = add(place)
      spent.current = true
      drag.current = {
        pointer: event.pointerId,
        kind: 'length',
        start,
        before: start,
        note,
        from: place,
        now: note,
        counts: true,
        sent: latest.current,
      }
    } else {
      const atEnd = place.x > hit.step + hit.length - GRIP
      drag.current = {
        pointer: event.pointerId,
        kind: atEnd ? 'length' : 'move',
        start,
        before: start.filter((one) => one !== hit),
        note: hit,
        from: place,
        now: hit,
        counts: false,
        sent: start,
      }
    }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  const move = (event: PointerEvent<HTMLElement>) => {
    const held = drag.current
    if (held?.pointer !== event.pointerId) return
    // Let go outside the window, or the page has another tune now.
    if (event.buttons === 0 || !same(latest.current, held.sent)) {
      drag.current = null
      return
    }
    const place = placeOf(event)
    if (!place) return
    const { note, from } = held
    const next =
      held.kind === 'length'
        ? { ...note, length: Math.max(1, Math.min(steps, place.step + 1) - note.step) }
        : {
            ...note,
            step: Math.max(0, Math.min(steps - note.length, note.step + place.step - from.step)),
            note:
              rows[
                Math.max(
                  0,
                  Math.min(
                    rows.length - 1,
                    rows.indexOf(note.note) + rows.indexOf(place.note) - rows.indexOf(from.note),
                  ),
                )
              ] ?? note.note,
          }
    if (sameNote(next, held.now)) return
    if (next.note !== held.now.note) player.current?.sample(next.note)
    const sent = put(held.before, null, next)
    const goesOn = held.counts
    held.now = next
    held.sent = sent
    held.counts = true
    spent.current = true
    setAt({
      step: Math.min(next.step + next.length - 1, Math.max(next.step, place.step)),
      note: next.note,
    })
    change(sent, { goesOn })
  }

  const cancel = () => {
    const held = drag.current
    drag.current = null
    if (held?.counts && same(latest.current, held.sent)) takeBack()
  }

  const click = (event: MouseEvent<HTMLElement>) => {
    drag.current = null
    if (spent.current) {
      spent.current = false
      return
    }
    // The keyboard and a screen reader press a button, and that has no place on the screen.
    const pressed = event.target instanceof Element ? event.target.closest('button') : null
    const { step, note } = pressed?.dataset ?? {}
    const place = step && note ? { step: Number(step), note: Number(note) } : placeOf(event)
    if (!place) return
    setAt(place)
    const hit = noteAt(latest.current, place.step, place.note)
    if (hit) change(latest.current.filter((one) => one !== hit))
    else add(place)
  }

  const go = (place: Place) => {
    setAt(place)
    grid.current
      ?.querySelector<HTMLElement>(`[data-step="${place.step}"][data-note="${place.note}"]`)
      ?.focus()
  }

  /** The next free place for a note in this direction, over others of its pitch. */
  const beyond = (note: TuneNote, across: number, up: number): TuneNote | null => {
    let next = note
    do {
      const to = rows[rows.indexOf(next.note) + up]
      next = { ...next, step: next.step + across, note: to ?? next.note }
      if (to === undefined || next.step < 0 || next.step + next.length > steps) return null
    } while (covers(latest.current, note, next))
    return next
  }

  const onUndoKey = (event: KeyboardEvent<HTMLDivElement>) => {
    onKeyDownOutside?.(event)
    if (event.defaultPrevented || event.shiftKey || event.altKey || undos === 0) return
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z') return
    event.preventDefault()
    undo()
  }

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    const pressed = event.target instanceof HTMLElement ? event.target.dataset : {}
    const step = Number(pressed.step)
    const note = Number(pressed.note)
    const row = rows.indexOf(note)
    if (!pressed.step || row < 0) return
    const hit = noteAt(latest.current, step, note)
    const by = MOVES[event.key]
    const longer = event.key === '+' || event.key === '=' ? 1 : event.key === '-' ? -1 : 0
    if (by) {
      const [across, up] = by
      if (event.shiftKey && hit) {
        const moved = beyond(hit, across, up)
        if (moved) {
          change(put(latest.current, hit, moved))
          if (moved.note !== hit.note) player.current?.sample(moved.note)
          go({ step: step + moved.step - hit.step, note: moved.note })
        }
      } else {
        const toRow = Math.max(0, Math.min(rows.length - 1, row + up))
        go({ step: Math.max(0, Math.min(steps - 1, step + across)), note: rows[toRow] ?? note })
      }
    } else if (event.key === 'Home') go({ step: 0, note })
    else if (event.key === 'End') go({ step: steps - 1, note })
    else if (hit && longer !== 0) {
      const next = {
        ...hit,
        length: Math.max(1, Math.min(steps - hit.step, hit.length + longer)),
      }
      const { length } = covers(latest.current, hit, next) ? hit : next
      if (length !== hit.length) change(put(latest.current, hit, next))
      setSaid(words.length(words.note(note), length))
      if (step >= hit.step + length) go({ step: hit.step + length - 1, note })
    } else if (hit && (event.key === 'Delete' || event.key === 'Backspace'))
      change(latest.current.filter((one) => one !== hit))
    else return
    event.preventDefault()
  }

  // Where Tab comes in: the last place, or else the first note.
  const [first] = tune
  const here =
    at && at.step < steps && rows.includes(at.note)
      ? at
      : { step: first?.step ?? 0, note: first?.note ?? rows.at(-1) ?? home }

  const rowWords = useRef(words)
  rowWords.current = words
  const place = useCallback(
    (note: number, step: number, held: boolean) =>
      rowWords.current.place(rowWords.current.note(note), step + 1, held),
    [],
  )
  const trouble: MicrophoneState | null =
    mic.state === 'off' || mic.state === 'on' || mic.state === 'asking' ? null : mic.state
  const level = useCallback(() => listener.current?.level() ?? 0, [])
  // A table whose cells take the focus one at a time. Then a screen reader leaves the arrows to it.
  const asGrid = { role: 'grid', 'aria-label': label }
  // The keys belong to everything inside, and this itself is nothing to press.
  const asRoot = { onKeyDown: onUndoKey }
  const size = { '--dz-tune-steps': steps } as CSSProperties

  return (
    <div
      {...rest}
      ref={root}
      className={className ? `dz-dot-tune ${className}` : 'dz-dot-tune'}
      {...asRoot}
    >
      <div className="dz-dot-tune-scroll">
        {/* Time goes from left to right in every language that writes music down. */}
        <div className="dz-dot-tune-board" dir="ltr" style={size}>
          <div className="dz-dot-tune-names" aria-hidden="true">
            {rows.map((note) => (
              <span key={note} data-home={(note - home) % 12 === 0 || undefined}>
                {/* Short, because it takes the room of the board. Read out it is a whole word. */}
                {words.note(note).replace(' sharp', '#')}
              </span>
            ))}
          </div>
          <div className="dz-dot-tune-grid" ref={grid}>
            <span className="dz-dot-tune-dots" aria-hidden="true">
              <canvas ref={canvas} />
            </span>
            <table
              {...asGrid}
              aria-describedby={`${id}-keys`}
              onKeyDown={onKeyDown}
              onClick={click}
              onPointerDown={down}
              onPointerMove={move}
              onPointerUp={() => {
                drag.current = null
              }}
              onPointerCancel={cancel}
              onFocus={(event) => {
                const { step, note } = event.target.dataset
                if (step && note) setAt({ step: Number(step), note: Number(note) })
              }}
            >
              <tbody>
                {rows.map((note) => (
                  <Row
                    key={note}
                    note={note}
                    steps={steps}
                    sounds={Array.from({ length: steps }, (_, step) => {
                      const hit = noteAt(tune, step, note)
                      return hit ? (hit.step === step ? '#' : '+') : '.'
                    }).join('')}
                    current={here.note === note ? here.step : -1}
                    place={place}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
      <span role="status" className="dz-hidden">
        {said}
      </span>
      <div className="dz-dot-tune-foot">
        <Button
          disabled={tune.length === 0 && !playing}
          focusableWhenDisabled
          onClick={() => {
            // It would hear itself.
            mic.stop()
            if (playing) player.current?.stop()
            else start()
          }}
        >
          {playing ? words.stop : words.play}
        </Button>
        {microphone ? (
          <VoiceInput
            className="dz-dot-tune-voice"
            state={
              mic.state === 'on'
                ? 'listening'
                : mic.state === 'asking'
                  ? 'asking'
                  : trouble || nothing
                    ? 'refused'
                    : 'idle'
            }
            level={level}
            color={color}
            onStart={() => {
              stopTunes()
              setLanded(null)
              setNothing(false)
              mic.start()
            }}
            onStop={() => {
              if (listener.current) write.current()
              else mic.stop()
            }}
            labels={{
              start: words.hum,
              stop: words.done,
              cancel: words.cancel,
              asking: words.asking,
              listening: words.listening,
              silent: words.silent,
              refused: trouble ? words[trouble] : words.nothing,
            }}
          />
        ) : null}
        <SegmentedControl
          className="dz-dot-tune-sound"
          label={words.sound}
          options={SOUNDS.map((value) => ({ value, label: words[value] }))}
          value={sound}
          onValueChange={(next) => {
            setSound(next)
            onSoundChange?.(next)
          }}
        />
        <div className="dz-dot-tune-edits">
          <Button
            variant="quiet"
            disabled={tune.length === 0}
            focusableWhenDisabled
            onClick={() => change([])}
          >
            {words.clear}
          </Button>
          <Button variant="quiet" disabled={undos === 0} focusableWhenDisabled onClick={undo}>
            {words.undo}
          </Button>
        </div>
      </div>
      <p id={`${id}-keys`} className="dz-dot-tune-keys">
        {words.keys}
      </p>
    </div>
  )
}

interface RowProps {
  note: number
  steps: number
  /** `#` where a note begins, `+` where it goes on, and `.` where nothing sounds. */
  sounds: string
  /** The step that Tab comes to, or -1. */
  current: number
  place: (note: number, step: number, held: boolean) => string
}

/** One pitch. Only the rows that changed are drawn again, or a drag over 64 steps would be late. */
const Row = memo(function Row({ note, sounds, current, place }: RowProps) {
  const cells = Array.from(sounds, (sound, step) => ({ sound, step }))
  return (
    <tr>
      {cells.map(({ sound, step }) => (
        <td key={step}>
          <button
            type="button"
            data-step={step}
            data-note={note}
            tabIndex={step === current ? 0 : -1}
            aria-pressed={sound !== '.'}
            aria-label={place(note, step, sound === '+')}
          />
        </td>
      ))}
    </tr>
  )
})
