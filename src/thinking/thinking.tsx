import {
  type ComponentPropsWithoutRef,
  type ReactNode,
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { Elapsed, formatDuration } from '../agent-run/time'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { ScrollArea } from '../scroll-area'
import { JumpButton, useFollow } from '../scroll-area/follow'
import { Fold } from './fold'
import './thinking.css'

export type ThinkingState = 'thinking' | 'done' | 'stopped' | 'failed'

export interface ThinkingLabels extends Record<ThinkingState, string> {
  duration: (milliseconds: number) => string
  /** On the button that goes back to the newest words. */
  jump: string
}

const LABELS: ThinkingLabels = {
  thinking: 'Thinking',
  done: 'Thought',
  stopped: 'Stopped thinking',
  failed: 'Could not finish thinking',
  duration: formatDuration,
  jump: 'Back to the end',
}

export interface ThinkingProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'color'> {
  className?: string | undefined
  /** What the model thought so far, as plain text. Leave it out when the provider keeps it back. */
  text?: string | undefined
  /** The thought drawn your own way, for example as Markdown, in place of `text`. */
  children?: ReactNode
  /** It opens by itself while the model is `thinking`, and folds to one line after that. */
  state?: ThinkingState | undefined
  /** When it began, as `Date.now()` gives it. Counted from its first moment here when left out. */
  startedAt?: number | undefined
  /** Milliseconds it took. Measured here when left out, for a thought that ends on this page. */
  duration?: number | undefined
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  color?: Tone | undefined
  labels?: Partial<ThinkingLabels> | undefined
}

const SIGNALS: Record<ThinkingState, Signal> = {
  thinking: 'busy',
  done: 'done',
  stopped: 'open',
  failed: 'failed',
}

const known = (time: number | undefined) =>
  time !== undefined && Number.isFinite(time) ? time : undefined

/** What a model thought before it answered. */
export function Thinking({
  className,
  text,
  children,
  state = 'done',
  startedAt,
  duration,
  open: controlled,
  defaultOpen,
  onOpenChange,
  color,
  labels,
  ...rest
}: ThinkingProps) {
  const words = { ...LABELS, ...labels }
  const busy = state === 'thinking'
  // What the reader chose. It holds from then on, whatever the model does.
  const [chosen, setChosen] = useState(defaultOpen)
  const [unfolded, setUnfolded] = useState(busy)
  const open = controlled ?? chosen ?? unfolded
  const isRead = useRef<() => boolean>(() => false)

  // Before the page is drawn, so that it folds in one movement.
  useLayoutEffect(() => {
    if (busy) setUnfolded(true)
    // Nothing is taken from someone who is in the middle of it.
    else if (!isRead.current()) setUnfolded(false)
  }, [busy])

  const [seen, setSeen] = useState<{ from: number; took?: number }>()
  useLayoutEffect(() => {
    if (!busy) return
    const from = Date.now()
    setSeen({ from })
    return () => setSeen({ from, took: Date.now() - from })
  }, [busy])
  const since = known(startedAt) ?? seen?.from
  const began = known(startedAt)
  const measured =
    seen?.took === undefined ? undefined : seen.from + seen.took - (began ?? seen.from)
  const took = Math.max(0, known(duration) ?? measured ?? Number.NaN)
  const time = Number.isNaN(took) ? undefined : words.duration(took)

  // Only that it began and how it ended. The thought itself is there to be read, not read out. One
  // that was over before this page came is no news.
  const [witnessed, setWitnessed] = useState(false)
  useEffect(() => {
    if (busy) setWitnessed(true)
  }, [busy])
  const content = children ?? (text?.trim() ? text : undefined)

  return (
    <Fold
      {...rest}
      className={className ? `dw-thinking ${className}` : 'dw-thinking'}
      data-state={state}
      aria-busy={busy || undefined}
      open={open}
      onOpenChange={(next) => {
        setChosen(next)
        onOpenChange?.(next)
      }}
      signal={SIGNALS[state]}
      color={color}
      title={
        <>
          {words[state]}
          {busy || !time ? null : <span className="dw-hidden">, {time}</span>}
        </>
      }
      time={
        busy ? (
          since === undefined ? null : (
            <Elapsed since={since} format={words.duration} />
          )
        ) : time ? (
          <span aria-hidden="true">{time}</span>
        ) : null
      }
      after={
        <span role="status" className="dw-hidden">
          {witnessed ? words[state] : null}
          {witnessed && !busy && time ? `, ${time}` : null}
        </span>
      }
    >
      {content === undefined ? null : (
        <Thought label={words[state]} busy={busy} open={open} jump={words.jump} isRead={isRead}>
          {children === undefined ? <div className="dw-thinking-plain">{text}</div> : children}
        </Thought>
      )}
    </Fold>
  )
}

interface ThoughtProps {
  label: string
  busy: boolean
  open: boolean
  jump: string
  /** Says whether someone is in the middle of it. */
  isRead: RefObject<() => boolean>
  children: ReactNode
}

/** Follows the newest words in a small box, so that the page around it stays where it is. */
function Thought({ label, busy, open, jump, isRead, children }: ThoughtProps) {
  const { content, box, following, away, follow } = useFollow<HTMLDivElement>({ enabled: busy })

  // As it was while the words came. There is nothing to follow after that.
  const left = useRef(false)
  if (busy) left.current = !following

  useLayoutEffect(() => {
    isRead.current = () => {
      const view = box()
      const selection = getSelection()
      const selects = selection && !selection.isCollapsed ? selection.anchorNode : null
      return (
        left.current || Boolean(view?.contains(document.activeElement) || view?.contains(selects))
      )
    }
    return () => {
      isRead.current = () => false
    }
  }, [isRead, box])

  // It ended at its last words. Someone who opens it later starts to read at the first.
  const wasBusy = useRef(busy)
  useLayoutEffect(() => {
    const view = box()
    if (open && view && !wasBusy.current) view.scrollTop = 0
  }, [open, box])
  useLayoutEffect(() => {
    wasBusy.current = busy
  }, [busy])

  return (
    <div className="dw-thinking-box">
      <ScrollArea label={label} className="dw-thinking-scroll">
        <div ref={content} className="dw-thinking-text">
          {children}
        </div>
      </ScrollArea>
      <JumpButton
        shown={away}
        onClick={() => {
          follow()
          box()?.focus({ preventScroll: true })
        }}
      >
        {jump}
      </JumpButton>
    </div>
  )
}
