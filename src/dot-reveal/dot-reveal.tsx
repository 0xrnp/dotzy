import { type ComponentPropsWithoutRef, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { SceneStage } from '../dot-morph/scene'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Gather, type MaskStyle } from './gather'
import { ghostOf } from './ghost'
import './dot-reveal.css'

export interface DotRevealProps extends Omit<ComponentPropsWithoutRef<'div'>, 'color'> {
  /**
   * Shows it when true, and takes it apart into dots when false. Left out, it appears once, when it
   * comes into view.
   */
  shown?: boolean | undefined
  /** Seconds that it waits first, for things that come one after another. */
  delay?: number | undefined
  /** One colour for all dots. The colours of what appears when left out. */
  color?: Tone | undefined
}

/** Milliseconds after which it is shown, when nothing says whether it is in sight. */
const SILENCE = 4000

/** Pixels of it that have to be in sight before it begins, or a part of it for this many milliseconds. */
const ENOUGH = 90
const PATIENCE = 700

/** What the box shows: all, nothing yet, or dots on their way. */
type State = 'shown' | 'waiting' | 'moving'

function setMask(element: HTMLElement | null, mask: MaskStyle | null): void {
  if (!element) return
  const { style } = element
  style.setProperty('--dz-dot-reveal-mask', mask?.image ?? '')
  style.maskSize = mask?.size ?? ''
  style.maskPosition = mask?.position ?? ''
  style.maskRepeat = mask?.repeat ?? ''
}

/**
 * Lets anything appear out of dots: words, a picture, a card. The dots fly to where the letters and
 * edges are, and become them. It is all there from the start for search and screen readers, and
 * stays in sight on a page without scripts.
 */
export function DotReveal({
  shown,
  delay = 0,
  color,
  className,
  children,
  ...rest
}: DotRevealProps) {
  const live = useLive()
  const { motion } = useDotzy()
  // What a server sent is in sight already, and does not go away again under the eyes of a reader.
  const [wasThere] = useState(!live)
  const [state, setState] = useState<State>(
    shown === false || (shown === undefined && !wasThere) ? 'waiting' : 'shown',
  )
  const [came, setCame] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Gather | null>(null)
  const latest = useRef({ motion, color, state })
  latest.current = { motion, color, state }

  const wanted = shown ?? came
  const watches = shown === undefined && !came
  useEffect(() => {
    if (!watches || !box.current) return
    let first = true
    let timer: ReturnType<typeof setTimeout> | undefined
    // A busy or hidden page is late as well, so silence only counts once frames were drawn.
    let frame = 0
    const silent = setTimeout(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          setCame(true)
          setState('shown')
        })
      })
    }, SILENCE)
    const watch = new IntersectionObserver(
      (entries) => {
        const entry = entries.at(-1)
        clearTimeout(timer)
        clearTimeout(silent)
        cancelAnimationFrame(frame)
        if (!entry?.isIntersecting) {
          // It is below what is seen, so nobody notices that it goes.
          if (first && wasThere) setState('waiting')
          first = false
          return
        }
        first = false
        const enough = entry.intersectionRatio > 0.2 || entry.intersectionRect.height > ENOUGH
        // Some boxes never come in further than this.
        if (enough) setCame(true)
        else timer = setTimeout(() => setCame(true), PATIENCE)
      },
      { threshold: [0, 0.05, 0.1, 0.21, 0.4] },
    )
    watch.observe(box.current)
    return () => {
      clearTimeout(timer)
      clearTimeout(silent)
      cancelAnimationFrame(frame)
      watch.disconnect()
    }
  }, [watches, wasThere])

  useEffect(() => {
    if (watches) return
    const { state } = latest.current
    if (state === (wanted ? 'shown' : 'waiting')) return
    if (state === 'moving') {
      scene.current?.to(wanted ? 1 : 0)
      return
    }
    const wait = wanted && delay > 0 && motion === 'lively' ? Math.min(60, delay) * 1000 : 0
    const go = () => {
      // The keyboard may have asked for it while it waited.
      if (wanted && latest.current.state === 'shown') return
      // Dots fly only for those who want movement. Everybody else gets a change, or none.
      setState(latest.current.motion === 'lively' ? 'moving' : wanted ? 'shown' : 'waiting')
    }
    if (wait === 0) {
      go()
      return
    }
    const timer = setTimeout(go, wait)
    return () => clearTimeout(timer)
  }, [watches, wanted, delay, motion])

  const goal = useRef(wanted)
  goal.current = wanted
  useLayoutEffect(() => {
    if (state !== 'moving' || !box.current || !canvas.current || !content.current) return
    const { color, motion } = latest.current
    const inside = content.current
    const end = (shown: boolean) => setState(shown ? 'shown' : 'waiting')
    let ghost = null
    try {
      ghost = ghostOf(inside, color)
    } catch {
      // It cannot be read, so it is shown without dots.
    }
    if (!ghost) {
      end(goal.current)
      return
    }
    const made = new Gather(ghost, {
      from: goal.current ? 0 : 1,
      to: goal.current ? 1 : 0,
      rtl: getComputedStyle(inside).direction === 'rtl',
      open: (mask) => setMask(inside, mask),
      end,
    })
    scene.current = made
    // Half of it would stay behind the mask after an error, so then it is all shown.
    let stage: SceneStage
    try {
      stage = new SceneStage(box.current, canvas.current, made, motion)
    } catch (error) {
      // What was built of it may still ask for a frame.
      made.step = () => false
      setMask(inside, null)
      end(true)
      reportError(error)
      return
    }
    const step = stage.step.bind(stage)
    stage.step = (dt) => {
      try {
        return step(dt)
      } catch (error) {
        end(true)
        throw error
      }
    }
    return () => {
      stage.destroy()
      scene.current = null
      setMask(inside, null)
    }
  }, [state])

  // For who turns movement off, or down, while the dots are still flying.
  useEffect(() => {
    if (motion !== 'lively' && latest.current.state === 'moving')
      setState(goal.current ? 'shown' : 'waiting')
  }, [motion])

  // The keyboard must never be in something that nobody can see.
  useEffect(() => {
    const element = box.current
    const focus = () => {
      setCame(true)
      setState('shown')
    }
    element?.addEventListener('focusin', focus)
    return () => element?.removeEventListener('focusin', focus)
  }, [])

  return (
    <div
      {...rest}
      ref={box}
      className={className ? `dz-dot-reveal ${className}` : 'dz-dot-reveal'}
      data-state={state}
    >
      <div ref={content} className="dz-dot-reveal-content">
        {children}
      </div>
      {state === 'moving' ? (
        <span className="dz-dot-reveal-dots" aria-hidden="true">
          <canvas ref={canvas} />
        </span>
      ) : null}
    </div>
  )
}
