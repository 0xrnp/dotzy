import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react'
import { Button } from '../button'
import { useWidth } from '../chart/use-plot'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { Icon, type IconName } from '../look/icon'
import { useLocale } from '../look/locale'
import { useDotwork } from '../look/provider'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import { cellsTo, countOf, type GameCell, type GameScreen, GameStage } from './stage'
import './game-board.css'

export type GameKey = 'up' | 'down' | 'left' | 'right' | 'action'

export interface GamePointer extends GameCell {
  /** A finger or the button of a mouse is on the board. */
  down: boolean
}

/** What the player did, for one step. */
export interface GameInput {
  /** Seconds that this step stands for. */
  dt: number
  keys: {
    /** Held on the keyboard now. */
    held: ReadonlySet<GameKey>
    /** Pressed, swiped or tapped since the last step, in order. */
    pressed: readonly GameKey[]
  }
  /** Where the pointer is, or null when it is not over the board. */
  pointer: GamePointer | null
}

export interface GameBoardLabels {
  start: string
  pause: string
  resume: string
  again: string
  paused: string
  over: string
  won: string
  score: string
  best: string
  up: string
  down: string
  left: string
  right: string
  /** How to play with a keyboard. An empty one shows nothing. */
  keys: string
  /** How to play on a touch screen. */
  touch: string
  /** Why a board that starts by itself has not. */
  still: string
}

export interface GameBoardProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'color' | 'children'> {
  /** Dots from left to right, 120 at most. */
  columns?: number | undefined
  /** Dots from top to bottom, 120 at most. */
  rows?: number | undefined
  /** Pixels from one dot to the next, at most. Smaller where there is no room. */
  size?: number | undefined
  /** Steps a second. */
  rate?: number | undefined
  /** Moves the game on by one step and draws it. Return `false` when it has come to rest. */
  onStep?: ((board: GameScreen, input: GameInput) => unknown) | undefined
  /** Draws the game as it is, without moving on. Called at first and after every change. */
  onDraw?: ((board: GameScreen) => void) | undefined
  /** Called before a game that is over starts again. */
  onRestart?: (() => void) | undefined
  /**
   * Called for every dot a press or a drag passes, `first` at the press. Swipes then steer nothing.
   * Up and down scroll the page, so a finger's first dot waits until it lifts or goes sideways.
   */
  onPointer?: ((at: GamePointer, first: boolean) => void) | undefined
  /** Called for every key at once, also while it rests. Return `true` to keep the key from the game. */
  onPress?: ((key: GameKey) => unknown) | undefined
  /** Time goes, when the page keeps it. */
  running?: boolean | undefined
  /** Where `running` starts, when the component keeps it. */
  defaultRunning?: boolean | undefined
  /** Called with the new `running`. */
  onRunningChange?: ((running: boolean) => void) | undefined
  /** The page holds the game still, for example while something covers it. */
  paused?: boolean | undefined
  /** The game has ended. The button then starts a new one. */
  over?: boolean | undefined
  /** It ended well. */
  won?: boolean | undefined
  /** Starts when it is first seen, in `lively` motion only. */
  autoStart?: boolean | undefined
  /**
   * Pauses when it leaves the screen, the tab or the focus, and waits for the player. Without it,
   * it only holds still while it cannot be seen, and then goes on.
   */
  pauseOnLeave?: boolean | undefined
  /** Shown above the board. */
  score?: number | undefined
  /** The best score so far. */
  best?: number | undefined
  /** More for the line above the board. */
  info?: ReactNode
  /** Says where things are, for screen readers. Asked after every step, and read out on a pause. */
  describe?: (() => string) | undefined
  /** Its name. */
  label?: string | undefined
  /** Colour of the lit dots and of the wire: one of the theme or any CSS colour. */
  color?: Tone | undefined
  /** The edges are open: what leaves on one side comes back on the other. The outline is broken. */
  open?: boolean | undefined
  /** A dot with a square around it, while the board has the keyboard. */
  cursor?: GameCell | undefined
  /** More controls, beside the button that starts it. */
  actions?: ReactNode
  /** Names a large button for the `action` key, which is then the space bar. */
  actionLabel?: string | undefined
  /** Large buttons to steer with. On touch screens when left out. */
  pad?: boolean | undefined
  labels?: Partial<GameBoardLabels> | undefined
}

const ENGLISH: GameBoardLabels = {
  start: 'Start',
  pause: 'Pause',
  resume: 'Resume',
  again: 'Play again',
  paused: 'Paused',
  over: 'Game over',
  won: 'You won',
  score: 'Score',
  best: 'Best',
  up: 'Up',
  down: 'Down',
  left: 'Left',
  right: 'Right',
  keys: 'Arrow keys or WASD to steer. Enter or P to start and pause.',
  touch: 'Tap to start, then swipe or use the buttons.',
  still: 'Motion is reduced, so it does not start by itself.',
}

const KEYS: Partial<Record<string, GameKey>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
  // By the place of the key, so that they stay together on every keyboard.
  KeyW: 'up',
  KeyS: 'down',
  KeyA: 'left',
  KeyD: 'right',
}
const DIRECTIONS = ['up', 'left', 'down', 'right'] as const
const ARROWS: Record<(typeof DIRECTIONS)[number], IconName> = {
  up: 'arrow-up',
  left: 'arrow-left',
  down: 'arrow-down',
  right: 'arrow-right',
}
/** Pixels a finger moves before it is a swipe. */
const SWIPE = 22
/** Pixels a finger wobbles in a tap, on a board that draws. */
const SLOP = 10
/** Seconds before the first step after a start, to get ready. */
const READY = 0.25
/** Milliseconds after the end in which a press does not start again, as it was meant for the game. */
const BREATH = 450
const WIRE = { taper: false, swell: 0.6, sag: 7, gap: 9, every: 64 } as const

/** What changes many times a second, and so is not state. */
interface Play {
  /** Seconds that are not yet a step. */
  due: number
  /** A step said that it has come to rest, or threw. */
  ended: boolean
  /** It runs because it starts by itself. */
  auto: boolean
  begun: boolean
  seen: boolean
  overAt: number
  pressed: GameKey[]
  held: Set<GameKey>
  /** The keys that are down, by their place, as two of them can stand for one. */
  places: Map<string, GameKey>
  pointer: GamePointer | null
  /** Where the swipe began, whether it has steered, and a finger's dot that is not drawn yet. */
  swipe: { x: number; y: number; done: boolean; wait: GamePointer | null } | null
}

const rateOf = (rate: number) => (rate > 0 ? Math.min(60, Math.max(0.5, rate)) : 8)

/** The frame a small game needs: a board of dots, a step, a score, and ways to steer it. */
export function GameBoard({
  columns = 16,
  rows = 16,
  size = 20,
  rate = 8,
  onStep,
  onDraw,
  onRestart,
  onPointer,
  onPress,
  running: controlled,
  defaultRunning = false,
  onRunningChange,
  paused = false,
  over = false,
  won = false,
  autoStart = false,
  pauseOnLeave = true,
  score,
  best,
  info,
  describe,
  label = 'Game',
  color = 'accent',
  open = false,
  cursor,
  actions,
  actionLabel,
  pad,
  labels,
  className,
  style,
  ...rest
}: GameBoardProps) {
  const words = { ...ENGLISH, ...labels }
  const across = countOf(columns, 16)
  const down = countOf(rows, 16)
  const largest = size > 0 ? Math.min(48, Math.max(4, size)) : 20
  const [own, setOwn] = useState(defaultRunning)
  const running = controlled ?? own
  const [begun, setBegun] = useState(false)
  if (running && !begun) setBegun(true)
  const [focused, setFocused] = useState(false)
  const [said, setSaid] = useState('')
  const live = useLive()
  const { motion, revision } = useDotwork()
  const locale = useLocale()
  const [root, width] = useWidth<HTMLDivElement>()
  const gap = width > 0 ? Math.max(2, Math.min(largest, (width - 2) / across)) : largest
  const field = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const description = useRef<HTMLSpanElement>(null)
  const stage = useRef<GameStage | null>(null)
  const id = useId()

  const latest = useRef({
    running,
    paused,
    over,
    rate,
    motion,
    autoStart,
    pauseOnLeave,
    onStep,
    onDraw,
    onRunningChange,
    describe,
    controlled: controlled !== undefined,
    across,
    down,
    gap,
  })
  latest.current = {
    running,
    paused,
    over,
    rate,
    motion,
    autoStart,
    pauseOnLeave,
    onStep,
    onDraw,
    onRunningChange,
    describe,
    controlled: controlled !== undefined,
    across,
    down,
    gap,
  }

  const play = useRef<Play>({
    due: 0,
    ended: false,
    auto: false,
    begun: false,
    seen: true,
    overAt: 0,
    pressed: [],
    held: new Set(),
    places: new Map(),
    pointer: null,
    swipe: null,
  })

  const setRunning = useCallback((next: boolean) => {
    const now = latest.current
    if (next === now.running) return
    // At once, so that no step runs between this and the next render.
    if (!now.controlled) {
      now.running = next
      setOwn(next)
    }
    now.onRunningChange?.(next)
  }, [])

  const start = useCallback(() => {
    Object.assign(play.current, { auto: false, begun: true, ended: false, due: -READY })
    // A game holds still while it cannot be seen. At once, because a smooth scroll passes
    // places where too little of it shows, and that would pause it again.
    if (!play.current.seen) {
      field.current?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' })
    }
    setRunning(true)
    stage.current?.wake()
  }, [setRunning])

  const tell = useCallback(() => {
    const node = description.current
    if (!node) return
    try {
      node.textContent = latest.current.describe?.() ?? ''
    } catch (error) {
      reportError(error)
    }
  }, [])

  const draw = useCallback(() => {
    const board = stage.current
    if (!board) return
    try {
      latest.current.onDraw?.(board)
    } catch (error) {
      reportError(error)
    }
    board.show(0.12)
    tell()
  }, [tell])

  const tick = useCallback(
    (dt: number) => {
      const now = latest.current
      const state = play.current
      const board = stage.current
      const still = !now.running || now.paused || now.over || state.ended || !state.seen
      if (!board || still || document.hidden) return false
      const step = 1 / rateOf(now.rate)
      state.due = Math.min(state.due + dt, step * 4)
      let ran = false
      while (state.due >= step && !state.ended) {
        state.due -= step
        const pressed = state.pressed
        state.pressed = []
        ran = true
        try {
          const input = { dt: step, keys: { held: state.held, pressed }, pointer: state.pointer }
          state.ended = latest.current.onStep?.(board, input) === false
        } catch (error) {
          // The loop that draws is shared by the whole page, so nothing may get out of here.
          state.ended = true
          reportError(error)
        }
      }
      if (ran) {
        board.show(Math.min(0.12, step * 0.8))
        tell()
      }
      if (state.ended) setRunning(false)
      return !state.ended
    },
    [setRunning, tell],
  )

  useEffect(() => {
    if (!canvas.current) return
    const { across, down, gap, motion } = latest.current
    stage.current = new GameStage(
      canvas.current,
      { columns: across, rows: down, gap, motion },
      tick,
    )
    return () => {
      stage.current?.destroy()
      stage.current = null
    }
  }, [tick])

  useEffect(() => {
    stage.current?.update({ columns: across, rows: down, gap, motion })
  }, [across, down, gap, motion])

  useEffect(() => stage.current?.refresh(revision), [revision])

  // After every render, because the game keeps its own state and any of it may have changed.
  useEffect(() => {
    stage.current?.setColor(color)
    draw()
  })

  useEffect(() => {
    if (running) play.current.ended = false
    stage.current?.wake()
  }, [running])

  useEffect(() => {
    if (!paused && !over) stage.current?.wake()
  }, [paused, over])

  useEffect(() => {
    if (motion !== 'lively' && play.current.auto) setRunning(false)
  }, [motion, setRunning])

  useEffect(() => {
    const element = field.current
    if (!element) return
    const state = play.current
    const leave = () => {
      state.held.clear()
      state.places.clear()
      if (latest.current.pauseOnLeave) setRunning(false)
    }
    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        if (!entry) return
        // A player cannot play half a board, unless the board is larger than the screen.
        const enough =
          (entry.intersectionRatio ?? 1) >= 0.5 ||
          (entry.intersectionRect?.height ?? 0) >= innerHeight / 2
        state.seen = entry.isIntersecting && enough
        if (!state.seen) return leave()
        const { autoStart, motion } = latest.current
        if (autoStart && motion === 'lively' && !state.begun) {
          Object.assign(state, { auto: true, begun: true, ended: false })
          setRunning(true)
        }
        stage.current?.wake()
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    )
    observer.observe(element)
    const tab = () => (document.hidden ? leave() : stage.current?.wake())
    document.addEventListener('visibilitychange', tab)
    // Nothing steers it once the keyboard is elsewhere.
    const box = root.current
    const blur = ({ relatedTarget }: FocusEvent) => {
      if (!(relatedTarget instanceof Node && box?.contains(relatedTarget))) leave()
    }
    box?.addEventListener('focusout', blur)
    // On all of it, because the keyboard may have gone to another of its controls by now.
    const release = (event: globalThis.KeyboardEvent) => {
      const place = event.code || event.key
      const key = state.places.get(place)
      if (!key) return
      state.places.delete(place)
      if (![...state.places.values()].includes(key)) state.held.delete(key)
    }
    box?.addEventListener('keyup', release)
    return () => {
      box?.removeEventListener('keyup', release)
      box?.removeEventListener('focusout', blur)
      observer.disconnect()
      document.removeEventListener('visibilitychange', tab)
    }
  }, [root, setRunning])

  const number = (value: number | undefined) =>
    typeof value === 'number' && Number.isFinite(value)
      ? new Intl.NumberFormat(locale).format(value)
      : null
  const shownScore = number(score)
  const shownBest = number(best)
  const state = over ? (won ? words.won : words.over) : !running && begun ? words.paused : ''

  const ending = useRef('')
  ending.current = shownScore === null ? '' : `${words.score} ${shownScore}.`
  useEffect(() => {
    if (over) {
      play.current.overAt = performance.now()
      setRunning(false)
      setSaid(`${won ? words.won : words.over}. ${ending.current}`)
    } else if (!running && play.current.begun) {
      setSaid([words.paused, description.current?.textContent].filter(Boolean).join('. '))
    } else setSaid('')
  }, [over, won, running, words.won, words.over, words.paused, setRunning])

  useEffect(() => {
    if (latest.current.running && shownScore !== null) setSaid(`${words.score} ${shownScore}`)
  }, [shownScore, words.score])

  /** `meant` is a press of the button, which nobody makes by the way, as they do a key. */
  const toggle = (meant = false) => {
    if (latest.current.over) {
      if (!meant && performance.now() - play.current.overAt < BREATH) return
      play.current.pressed = []
      onRestart?.()
      latest.current.over = false
      start()
    } else if (latest.current.running) {
      play.current.auto = false
      setRunning(false)
    } else start()
  }

  /** Gives the game a key for its next step, and starts it with a direction. */
  const queue = (key: GameKey) => {
    const now = latest.current
    if (now.over || now.paused) return
    if (!now.running) {
      if (key === 'action') return
      start()
    }
    play.current.pressed = [...play.current.pressed.slice(-7), key]
  }

  /** Returns whether the page kept the key. */
  const press = (key: GameKey, repeat = false) => {
    const kept = onPress?.(key) === true
    if (!kept && !repeat) queue(key)
    return kept
  }

  const startByHand = () => {
    toggle(true)
    field.current?.focus({ preventScroll: true })
  }

  const hold = (event: KeyboardEvent, key: GameKey) => {
    play.current.places.set(event.code || event.key, key)
    play.current.held.add(key)
  }

  // On the board and its own buttons only, so that sliders and fields beside it keep their keys.
  const keyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const direction = KEYS[event.key] ?? KEYS[event.code]
    if (direction) {
      hold(event, direction)
      const kept = press(direction, event.repeat)
      // A game that is over has no use for it, so it scrolls the page. Not at once, as the
      // presses of that moment were still meant for the game.
      const spent = latest.current.over && performance.now() - play.current.overAt >= BREATH
      if (kept || !spent) event.preventDefault()
      return
    }
    if (event.code === 'KeyP' || event.key === 'p') {
      event.preventDefault()
      if (!event.repeat) toggle()
      return
    }
    // A button that has the keyboard is pressed by Enter and space itself.
    const onBoard = event.currentTarget === field.current
    if (!onBoard || (event.key !== 'Enter' && event.key !== ' ')) return
    event.preventDefault()
    if (event.key === ' ') {
      hold(event, 'action')
      if (!event.repeat && onPress?.('action') === true) return
      if (actionLabel !== undefined && latest.current.running) {
        if (!event.repeat) queue('action')
        return
      }
    }
    if (!event.repeat) toggle()
  }

  const point = (event: PointerEvent<HTMLDivElement>, down: boolean): GamePointer | null => {
    const cell = stage.current?.cellAt(event.clientX, event.clientY)
    return cell ? { ...cell, down } : null
  }

  const pointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !event.isPrimary) return
    event.currentTarget.setPointerCapture?.(event.pointerId)
    const state = play.current
    state.swipe = { x: event.clientX, y: event.clientY, done: false, wait: null }
    state.pointer = point(event, true)
    if (!state.pointer || !onPointer) return
    // A finger may be on its way to scroll the page.
    if (event.pointerType === 'touch') state.swipe.wait = state.pointer
    else onPointer(state.pointer, true)
  }

  const pointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return
    const state = play.current
    const { swipe, pointer: before } = state
    const at = point(event, swipe !== null)
    state.pointer = at
    if (!swipe) return
    const [x, y] = [event.clientX - swipe.x, event.clientY - swipe.y]
    const far = Math.max(Math.abs(x), Math.abs(y))
    if (onPointer) {
      const { wait } = swipe
      if (wait) {
        if (far < SLOP) return
        // Up and down are for the page, also where it has nothing to scroll.
        if (Math.abs(y) >= Math.abs(x)) {
          state.swipe = null
          state.pointer = null
          return
        }
        swipe.wait = null
        onPointer(wait, true)
      }
      if (!at) return
      const from = wait ?? before
      const passed = from ? cellsTo(from, at) : [at]
      for (const cell of passed) onPointer({ ...cell, down: true }, false)
      return
    }
    if (far < SWIPE) return
    // From here on, so that one finger can turn again without being lifted.
    state.swipe = { x: event.clientX, y: event.clientY, done: true, wait: null }
    // Over a board that does not run, a finger is on its way to scroll the page.
    if (event.pointerType === 'touch' && !latest.current.running) return
    press(Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'down' : 'up')
  }

  const pointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary) return
    const state = play.current
    const { swipe } = state
    state.swipe = null
    if (state.pointer) state.pointer = { ...state.pointer, down: false }
    // A tap: the dot that waited is drawn now.
    if (swipe?.wait) onPointer?.(swipe.wait, true)
    if (!swipe || swipe.done || onPointer) return
    if (state.pointer) {
      stage.current?.ripple(state.pointer.column, state.pointer.row)
      stage.current?.show(0.12)
      stage.current?.wake()
    }
    if (!latest.current.running) toggle()
    else if (actionLabel !== undefined) press('action')
  }

  const padButton = (key: GameKey, name: string, children: ReactNode) => {
    return (
      <button
        key={key}
        type="button"
        className="dw-game-key"
        data-key={key}
        aria-label={name}
        onKeyDown={keyDown}
        // At the press and not at the release, and the keyboard stays where it was.
        onPointerDown={(event) => {
          if (event.button === 0) press(key)
        }}
        onMouseDown={(event) => event.preventDefault()}
        // A keyboard or a screen reader presses without a pointer.
        onClick={(event) => {
          if (event.detail === 0) press(key)
        }}
      >
        {children}
      </button>
    )
  }

  const signal: Signal = over
    ? won
      ? 'done'
      : 'failed'
    : running && !paused
      ? 'live'
      : focused
        ? 'lit'
        : 'idle'
  const action = over ? words.again : running ? words.pause : begun ? words.resume : words.start

  return (
    <div
      {...rest}
      ref={root}
      className={className ? `dw-game ${className}` : 'dw-game'}
      data-running={running || undefined}
      data-over={over || undefined}
      style={style}
    >
      <div
        className="dw-game-body"
        style={{ '--dw-game-width': `${gap * across + 2}px` } as CSSProperties}
      >
        <div className="dw-game-line">
          {shownScore === null ? null : (
            <span>
              {words.score}{' '}
              <b key={shownScore} className="dw-game-score">
                {shownScore}
              </b>
            </span>
          )}
          {shownBest === null ? null : (
            <span>
              {words.best} <b>{shownBest}</b>
            </span>
          )}
          {info ? <span>{info}</span> : null}
          <span className="dw-game-state">{state}</span>
        </div>
        <div
          ref={field}
          role="application"
          tabIndex={live ? 0 : undefined}
          aria-label={label}
          aria-describedby={`${id}keys ${id}state`}
          className="dw-game-field"
          data-open={open || undefined}
          data-draws={onPointer ? '' : undefined}
          style={live ? undefined : { width: gap * across + 2, aspectRatio: `${across} / ${down}` }}
          onKeyDown={keyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPointerDown={pointerDown}
          onPointerMove={pointerMove}
          onPointerUp={pointerUp}
          onPointerCancel={() => {
            play.current.swipe = null
            play.current.pointer = null
          }}
          onPointerLeave={() => {
            if (!play.current.swipe) play.current.pointer = null
          }}
          onContextMenu={(event) => event.preventDefault()}
        >
          <span className="dw-game-dots" aria-hidden="true">
            <canvas ref={canvas} />
          </span>
          {cursor ? (
            <span
              className="dw-game-cursor"
              aria-hidden="true"
              style={{
                left: `${(cursor.column / across) * 100}%`,
                top: `${(cursor.row / down) * 100}%`,
                width: `${100 / across}%`,
                height: `${100 / down}%`,
              }}
            />
          ) : null}
        </div>
        <Wire className="dw-game-wire" signal={signal} color={color} options={WIRE} />
        {live ? (
          <>
            {pad === false ? null : (
              <div className="dw-game-pad" data-always={pad || undefined}>
                <div className="dw-game-arrows">
                  {DIRECTIONS.map((key) => padButton(key, words[key], <Icon name={ARROWS[key]} />))}
                </div>
                {actionLabel === undefined ? null : padButton('action', actionLabel, actionLabel)}
              </div>
            )}
            {autoStart && motion !== 'lively' && !begun && words.still ? (
              <p className="dw-game-note">{words.still}</p>
            ) : null}
            <div className="dw-game-controls">
              <Button
                className="dw-game-start"
                variant={running && !over ? 'quiet' : 'solid'}
                onKeyDown={keyDown}
                // Safari takes the keyboard away from the board at a press, which would pause.
                onMouseDown={(event) => event.preventDefault()}
                onClick={startByHand}
              >
                {action}
              </Button>
              {actions}
            </div>
          </>
        ) : null}
        {words.keys ? (
          <p className="dw-game-hint" data-for="keys" id={`${id}keys`}>
            {words.keys}
          </p>
        ) : null}
        {words.touch ? (
          <p className="dw-game-hint" data-for="touch">
            {words.touch}
          </p>
        ) : null}
      </div>
      <span ref={description} id={`${id}state`} className="dw-hidden" />
      <span role="status" className="dw-hidden">
        {said}
      </span>
    </div>
  )
}
