import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Elapsed, formatDuration } from '../agent-run/time'
import type { Tone } from '../engine/wire'
import { useDotwork } from '../look/provider'
import { useTook } from '../thinking/took'
import { listen } from './listen'
import { GAP, share, type VoiceState, VoiceWire } from './voice-wire'
import './voice-input.css'

export type { VoiceState }

export interface VoiceInputLabels {
  /** On the button. */
  start: string
  stop: string
  /** While the browser asks for the microphone. A press takes it back. */
  cancel: string
  /** Under the button, and read out. */
  asking: ReactNode
  listening: ReactNode
  thinking: ReactNode
  refused: ReactNode
  /** When it has listened for a while without a sound. */
  silent: ReactNode
}

const LABELS: VoiceInputLabels = {
  start: 'Speak',
  stop: 'Stop',
  cancel: 'Cancel',
  asking: 'Allow the microphone in your browser',
  listening: 'Listening',
  thinking: 'Writing it down',
  refused: 'No microphone. Allow it for this site, then try again',
  silent: 'Nothing heard yet. Is this the right microphone?',
}

export interface VoiceInputProps
  extends Omit<
    ComponentPropsWithoutRef<'button'>,
    'children' | 'className' | 'color' | 'type' | 'value'
  > {
  className?: string | undefined
  /** What happens now. Your page listens, and this shows it. */
  state?: VoiceState | undefined
  /**
   * How loud it is, from 0 to 1. A function is asked in every frame, which saves a render for each
   * change.
   */
  level?: number | (() => number) | undefined
  /** Measures the level of this stream instead. Nothing is recorded, and stopping it is yours. */
  stream?: MediaStream | null | undefined
  /**
   * Ask for the microphone here. If it returns a promise, the button says so until that settles,
   * and a promise that fails is shown as `refused`. The signal aborts when the reader cancels:
   * stop a stream that comes after that.
   */
  onStart?: ((task: { signal: AbortSignal }) => unknown) | undefined
  /** Called for a press while it asks or listens. */
  onStop?: (() => void) | undefined
  /** Called when `onStart` fails, as when the microphone is refused. */
  onStartError?: ((error: unknown) => void) | undefined
  disabled?: boolean | undefined
  color?: Tone | undefined
  labels?: Partial<VoiceInputLabels> | undefined
}

/** Seconds without a sound before it says so. */
const PATIENCE = 5
/** What a quiet room makes. */
const HUSH = 0.06

/** A button that listens, with a wire that moves with the voice. */
export function VoiceInput({
  className,
  state: given = 'idle',
  level,
  stream,
  onStart,
  onStop,
  onStartError,
  disabled = false,
  color,
  labels,
  onClick,
  ...rest
}: VoiceInputProps) {
  const words = { ...LABELS, ...labels }
  const { motion, revision } = useDotwork()
  const [own, setOwn] = useState<'asking' | 'refused' | null>(null)
  const [lit, setLit] = useState(false)
  // What the page says counts. The rest is for a page that only waits for a microphone.
  const state = given === 'idle' ? (own ?? 'idle') : given
  const listening = state === 'listening'
  const { since } = useTook(listening, undefined, undefined)

  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const wire = useRef<VoiceWire | null>(null)
  const heard = useRef<() => number>(() => 0)
  const task = useRef<AbortController | null>(null)
  /** A start that the page went on from, before it was answered. */
  const passed = useRef<AbortController | null>(null)
  const now = useRef({ motion, level })
  now.current = { motion, level }

  useEffect(
    () => () => {
      task.current?.abort()
      task.current = null
    },
    [],
  )

  // The page has moved on from here, so what went wrong before is old.
  useEffect(() => {
    if (given === 'idle') return
    setOwn(null)
    passed.current = task.current
  }, [given])

  useLayoutEffect(() => {
    const element = box.current
    if (!element || !canvas.current) return
    const columns = () => Math.max(8, Math.floor(element.clientWidth / GAP))
    const drawn = new VoiceWire(canvas.current, columns(), now.current.motion, () =>
      heard.current(),
    )
    wire.current = drawn
    const size = new ResizeObserver(() => drawn.resize(columns()))
    size.observe(element)
    return () => {
      size.disconnect()
      drawn.destroy()
      wire.current = null
    }
  }, [])
  useEffect(() => wire.current?.setMotion(motion), [motion])
  useEffect(() => wire.current?.refresh(revision), [revision])
  useEffect(() => wire.current?.show(state, lit && !disabled, color), [state, lit, disabled, color])

  const unmeasured = level === undefined
  const [silent, setSilent] = useState(false)
  useEffect(() => {
    if (!listening) return
    const meter = unmeasured && stream ? listen(stream) : null
    let quiet = 0
    heard.current = () => {
      const { level } = now.current
      const loud = share(typeof level === 'function' ? level() : (level ?? meter?.level() ?? 0))
      if (loud > HUSH) quiet = -1
      return loud
    }
    const timer = setInterval(() => {
      // Silence is only news from something that can hear.
      if (unmeasured && !meter?.isAwake()) return
      // It may be out of sight, where nobody draws and so nobody asks.
      heard.current()
      if (quiet < 0) {
        setSilent(false)
        clearInterval(timer)
      } else if (++quiet >= PATIENCE) setSilent(true)
    }, 1000)
    return () => {
      clearInterval(timer)
      heard.current = () => 0
      meter?.stop()
      setSilent(false)
    }
  }, [listening, stream, unmeasured])

  const start = async () => {
    task.current?.abort()
    const mine = new AbortController()
    task.current = mine
    setOwn(null)
    let failed = false
    try {
      const answer = onStart?.({ signal: mine.signal })
      if (isThenable(answer)) {
        setOwn('asking')
        await answer
      }
    } catch (error) {
      failed = true
      if (!mine.signal.aborted) onStartError?.(error)
    }
    if (task.current !== mine) return
    task.current = null
    setOwn(failed ? 'refused' : null)
  }

  const press = () => {
    if (state === 'thinking') return
    if (state === 'asking' || listening) {
      task.current?.abort()
      task.current = null
      setOwn(null)
      onStop?.()
    } else if (!task.current || task.current === passed.current) void start()
  }

  const label = listening ? words.stop : state === 'asking' ? words.cancel : words.start
  const said = state === 'idle' ? null : silent && listening ? words.silent : words[state]

  return (
    <div className={className ? `dw-voice ${className}` : 'dw-voice'} data-state={state}>
      <button
        {...rest}
        type="button"
        className="dw-voice-button"
        disabled={disabled}
        aria-disabled={state === 'thinking' || undefined}
        aria-busy={state === 'thinking' || state === 'asking' || undefined}
        onClick={(event) => {
          onClick?.(event)
          if (!event.defaultPrevented) press()
        }}
        onFocus={(event) => {
          rest.onFocus?.(event)
          setLit(true)
        }}
        onBlur={(event) => {
          rest.onBlur?.(event)
          setLit(false)
        }}
      >
        <span className="dw-voice-words">
          <span>{label}</span>
          {listening && since !== undefined ? (
            <span className="dw-voice-time" aria-hidden="true">
              <Elapsed since={since} format={formatDuration} />
            </span>
          ) : null}
        </span>
        <span ref={box} className="dw-voice-wire" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
      </button>
      <span role="status" className="dw-voice-said">
        {said}
      </span>
    </div>
  )
}

const isThenable = (value: unknown): value is PromiseLike<unknown> =>
  typeof value === 'object' && value !== null && 'then' in value && typeof value.then === 'function'
