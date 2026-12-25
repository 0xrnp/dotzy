import { Button } from '@base-ui/react/button'
import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  useEffect,
  useReducer,
  useRef,
  useState,
} from 'react'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { type DotMorphShape, labelOf } from './shape'
import { MorphStage } from './stage'
import './dot-morph.css'

export interface DotMorphProps
  extends Omit<ComponentPropsWithoutRef<'span'>, 'children' | 'color'> {
  /** What the dots can be, one after another: text, a picture, a path, or points of your own. */
  shapes: readonly DotMorphShape[]
  /** Which shape is shown, counted from 0, when the page keeps it. */
  index?: number | undefined
  /** The shape at the start. */
  defaultIndex?: number | undefined
  /** Called when `every` goes on to the next shape. */
  onIndexChange?: ((index: number) => void) | undefined
  /**
   * Seconds until it goes on by itself, in `lively` motion only. It waits while someone points at
   * it or has the focus in it, and while nobody can see it.
   */
  every?: number | undefined
  /** Pixels from one dot to the next, 3.5 at the least. Left out, it fits the width. */
  gap?: number | undefined
  /** The colour of every shape without one of its own. */
  color?: Tone | undefined
  /** Names the button that stops `every`. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

/** Timers of a browser cannot count further than this, and then do not wait at all. */
const LONGEST = 2 ** 31 - 1
/** A flight takes this long. Without a rest after it nobody could read a word. */
const SHORTEST = 1500
const NOBODY = { pointer: false, focus: false, hidden: false, away: false }

const holding = (old: typeof NOBODY, part: Partial<typeof NOBODY>): typeof NOBODY => ({
  ...old,
  ...part,
})

/** Says when it is another shape, also for a page that makes new objects in every render. */
function keyOf(shape: DotMorphShape | undefined, index: number): string {
  if (!shape) return ''
  if ('text' in shape) return `text ${shape.text}`
  if ('src' in shape) return `src ${shape.src}`
  if ('path' in shape) return `path ${shape.stroke} ${shape.viewBox} ${shape.path}`
  return `points ${index}`
}

/** The longest line decides how large the words can be before there are dots. */
const lettersOf = (text: string) =>
  text.split('\n').reduce((most, line) => Math.max(most, Math.min(line.length, 24)), 4)

/**
 * Thousands of dots that fly from one shape to the next. Its box decides how large it is: set a
 * height or an `aspect-ratio`. The pointer pushes the dots aside, and a press sends a ring through
 * them.
 */
export function DotMorph({
  shapes,
  index,
  defaultIndex = 0,
  onIndexChange,
  every = 0,
  gap,
  color = 'accent',
  pauseLabel = 'Stop the changing shapes',
  playLabel = 'Let the shapes change',
  className,
  style,
  onPointerEnter,
  onPointerMove,
  onPointerLeave,
  onPointerCancel,
  onPointerDown,
  ...rest
}: DotMorphProps) {
  const live = useLive()
  // In the HTML of a server the words were already there. Then the dots take their place at once.
  const [wasThere] = useState(!live)
  const [shown, setShown] = useState<'waiting' | 'dots' | 'words'>('waiting')
  const [own, setOwn] = useState(defaultIndex)
  const [paused, setPaused] = useState(false)
  const [held, hold] = useReducer(holding, NOBODY)
  const box = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<MorphStage | null>(null)
  const { motion, revision } = useDotzy()
  const first = useRef(motion)

  const count = shapes.length
  const asked = index ?? own
  const at = Number.isFinite(asked) ? Math.max(0, Math.min(count - 1, Math.trunc(asked))) : 0
  const shape = shapes[at]
  const label = shape ? labelOf(shape) : ''
  const repeats = every > 0 && count > 1 && motion === 'lively'
  const goesOn = repeats && !paused && !Object.values(held).some(Boolean)

  useEffect(() => {
    if (!live || !box.current || !canvas.current) return
    const made = new MorphStage(box.current, canvas.current, {
      motion: first.current,
      wasThere,
      onDrawn: () => setShown('dots'),
      onSeen: (seen) => hold({ away: !seen }),
    })
    stage.current = made
    if (!made.draws) setShown('words')
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [live, wasThere])

  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])
  // After every render, because the stage itself finds out what is different.
  useEffect(() => {
    if (!shape) return
    stage.current?.show({ shape, key: keyOf(shape, at), color: shape.color ?? color, gap })
    if (count > 1) stage.current?.prepare(shapes[(at + 1) % count])
  })

  useEffect(() => {
    const look = () => hold({ hidden: document.hidden })
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [])

  const change = useRef(onIndexChange)
  change.current = onIndexChange
  useEffect(() => {
    if (!goesOn) return
    // Again and again, because a page that keeps the index may not want to go on just now.
    const timer = setInterval(
      () => {
        const next = (at + 1) % count
        setOwn(next)
        change.current?.(next)
      },
      Math.min(LONGEST, Math.max(SHORTEST, every * 1000)),
    )
    return () => clearInterval(timer)
  }, [goesOn, every, at, count])

  // The words stay in sight until there are dots, and for good in a browser that cannot draw.
  const hidden = shown === 'dots' || (shown === 'waiting' && !wasThere)
  const letters = { '--dz-morph-letters': lettersOf(label) } as CSSProperties
  return (
    <span
      {...rest}
      ref={box}
      style={{ ...letters, ...style }}
      className={className ? `dz-dot-morph ${className}` : 'dz-dot-morph'}
      onPointerEnter={(event) => {
        onPointerEnter?.(event)
        hold({ pointer: true })
      }}
      onPointerMove={(event) => {
        onPointerMove?.(event)
        stage.current?.point({ x: event.clientX, y: event.clientY })
      }}
      onPointerLeave={(event) => {
        onPointerLeave?.(event)
        hold({ pointer: false })
        stage.current?.point(null)
      }}
      onPointerCancel={(event) => {
        onPointerCancel?.(event)
        hold({ pointer: false })
        stage.current?.point(null)
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event)
        stage.current?.press({ x: event.clientX, y: event.clientY })
      }}
    >
      <span
        className={hidden ? 'dz-dot-morph-words dz-hidden' : 'dz-dot-morph-words'}
        aria-live={repeats && !paused ? 'off' : 'polite'}
      >
        {label}
      </span>
      {live ? (
        <span className="dz-dot-morph-dots" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
      ) : null}
      {live && repeats ? (
        <Button
          className="dz-dot-morph-turn"
          aria-label={paused ? playLabel : pauseLabel}
          data-paused={paused || undefined}
          onFocus={() => hold({ focus: true })}
          onBlur={() => hold({ focus: false })}
          onClick={() => {
            setPaused(!paused)
            // The pointer and the focus are still here, and it was asked to go on all the same.
            if (paused) hold({ pointer: false, focus: false })
          }}
        >
          <svg viewBox="0 0 14 14" aria-hidden="true">
            <path d={paused ? 'M2 1v12l11-6z' : 'M2 1h3.5v12H2zM8.5 1H12v12H8.5z'} />
          </svg>
        </Button>
      ) : null}
    </span>
  )
}
