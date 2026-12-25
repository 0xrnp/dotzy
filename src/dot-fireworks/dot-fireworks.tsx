import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react'
import { lettersOf } from '../dot-morph/shape'
import { Turn } from '../dot-morph/turn'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { playOver } from './show'
import { FireworksStage } from './stage'
import './dot-fireworks.css'

export interface FireworksOptions {
  /** The colours of the bursts, in turns. Those of the theme when left out. */
  colors?: readonly Tone[] | undefined
  /** The colour of the words. */
  color?: Tone | undefined
}

export interface DotFireworksProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'color'>,
    FireworksOptions {
  /** The words that the sparks write. Without them there are only fireworks. */
  children?: string | number | readonly (string | number)[] | undefined
  /**
   * How many times it plays, or `endless` to go on and on, in `lively` motion only. With 0 the words
   * are there and nothing goes off, except for a press.
   */
  shows?: number | 'endless' | undefined
  /** What is left in the sky at the end: the words, in dots at rest, or nothing. */
  after?: 'words' | 'nothing' | undefined
  /** Called when the last spark of the last show is out. */
  onEnd?: (() => void) | undefined
  /** Something in front of the sky, at its lower edge, such as a button. */
  front?: ReactNode
  /** Names the button that stops everything in the air. */
  pauseLabel?: string | undefined
  /** Names the same button once it has stopped. */
  playLabel?: string | undefined
}

const COLORS: readonly Tone[] = ['accent', 'series2', 'series3', 'series4', 'good']

const countOf = (shows: number | 'endless') => {
  if (shows === 'endless') return Number.POSITIVE_INFINITY
  return Number.isNaN(shows) ? 1 : Math.max(0, Math.ceil(shows))
}

/**
 * Fireworks that write your words in the sky. They play once the box is in sight, and a press sends
 * a rocket to that place. For a small thing that succeeded take `Burst`, and for a big one
 * `useFireworks`, which plays over the page.
 */
export function DotFireworks({
  children,
  shows = 1,
  after = 'words',
  colors = COLORS,
  color = 'accent',
  onEnd,
  front,
  pauseLabel = 'Stop the fireworks',
  playLabel = 'Go on with the fireworks',
  className,
  style,
  onPointerDown,
  ...rest
}: DotFireworksProps) {
  const live = useLive()
  const [draws, setDraws] = useState(true)
  /** The words are seen as text, because sparks cannot write them. */
  const [plain, setPlain] = useState(false)
  const [over, setOver] = useState(false)
  const [paused, setPaused] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<FireworksStage | null>(null)
  const { motion, revision } = useDotzy()
  const words = [children ?? ''].flat().join('')
  const count = countOf(shows)
  const latest = useRef({ motion, onEnd })
  latest.current = { motion, onEnd }

  useEffect(() => {
    if (!live || !box.current || !canvas.current) return
    const made = new FireworksStage(box.current, canvas.current, {
      motion: latest.current.motion,
      follows: true,
      onPlay: () => setOver(false),
      onWritten: (written) => setPlain(!written),
      onEnd: () => {
        setOver(true)
        latest.current.onEnd?.()
      },
    })
    stage.current = made
    if (!made.draws) setDraws(false)
    return () => {
      made.destroy()
      stage.current = null
    }
  }, [live])

  // Pages write the list of colours anew in every render.
  const palette = JSON.stringify(colors)
  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])
  useEffect(() => stage.current?.pause(paused), [paused])
  useEffect(() => {
    // On a page from a server there is no stage before scripts run.
    if (!live) return
    stage.current?.play({
      words,
      shows: count,
      color,
      colors: JSON.parse(palette) as Tone[],
      stays: after === 'words',
    })
  }, [live, words, count, color, palette, after])

  const letters = { '--dz-morph-letters': lettersOf(words) } as CSSProperties
  const plays = live && draws
  return (
    <div
      {...rest}
      ref={box}
      style={{ ...letters, ...style }}
      className={className ? `dz-dot-fireworks ${className}` : 'dz-dot-fireworks'}
      onPointerDown={(event) => {
        onPointerDown?.(event)
        // Also not for a menu that belongs to the front and lies elsewhere in the page.
        const { target, currentTarget } = event
        if (!(target instanceof Element) || !currentTarget.contains(target)) return
        if (target.closest('.dz-dot-fireworks-front, .dz-dot-turn')) return
        stage.current?.press({ x: event.clientX, y: event.clientY })
      }}
    >
      {words ? (
        <span
          className={
            plays && !plain ? 'dz-dot-fireworks-words dz-hidden' : 'dz-dot-fireworks-words'
          }
        >
          {words}
        </span>
      ) : null}
      {live ? (
        <span className="dz-dot-fireworks-dots" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
      ) : null}
      {front ? <div className="dz-dot-fireworks-front">{front}</div> : null}
      {plays && motion === 'lively' && !over ? (
        <Turn
          paused={paused}
          label={paused ? playLabel : pauseLabel}
          onPress={() => setPaused(!paused)}
        />
      ) : null}
    </div>
  )
}

/**
 * A function that plays fireworks over the whole page, for a moment such as "it is published". It
 * writes the words it is given, says them to screen readers, and never takes a press or the focus.
 * The promise it gives is kept when the last spark is out.
 */
export function useFireworks({
  colors = COLORS,
  color = 'accent',
}: FireworksOptions = {}): (words?: string) => Promise<void> {
  const { motion, revision, portal } = useDotzy()
  const latest = useRef({ motion, revision, portal, colors, color })
  latest.current = { motion, revision, portal, colors, color }
  return useCallback((words = '') => {
    const { motion, revision, portal, colors, color } = latest.current
    const home = portal === undefined ? document.body : portal
    // Without words there is nothing to say to somebody who wants no movement.
    if (!home || (motion !== 'lively' && !words.trim())) return Promise.resolve()
    const script = { words: words.trim(), shows: 1, color, colors, stays: false }
    return playOver(home, script, motion, revision)
  }, [])
}
