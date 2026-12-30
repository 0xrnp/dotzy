import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import { Wire } from '../wire'
import { codeOf, pathsOf, type QRCodeCorrection, QUIET } from './code'
import { CodeStage } from './stage'
import './qr-code.css'

export interface QRCodeProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'role' | 'aria-label'> {
  /** What a scanner reads: an address, or any other text. Shorter ones have larger dots. */
  value: string
  /**
   * Where the code leads, in words, for those who cannot see it. Give them the link itself beside
   * it too: nobody can scan the phone they hold.
   */
  label: string
  /** Width in pixels, with the empty edge that scanners need. Less where there is no room. */
  size?: number | undefined
  /**
   * How much of it can be dirty or covered and still be read: about 7, 15, 25 or 30%. More makes a
   * finer code. It takes the next level by itself when that costs nothing.
   */
  correction?: QRCodeCorrection | undefined
  /** Shown while `value` is empty. */
  emptyText?: ReactNode
  /** Shown when `value` is longer than a code can hold, which is about 2,300 letters. */
  tooLongText?: ReactNode
}

/** Larger than on a screen, because on paper a dot is not a number of whole pixels. */
const PRINTED = 1.1
const BROKEN = { taper: false, sag: 6, still: true } as const

/** A code to scan, made of dots. It is dark on light in every theme, as scanners expect. */
export function QRCode({
  value,
  label,
  size = 200,
  correction = 'medium',
  emptyText = 'Nothing to scan yet',
  tooLongText = 'This is too long for a code',
  className,
  style,
  ...rest
}: QRCodeProps) {
  const live = useLive()
  const [wasThere] = useState(!live)
  const panel = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<CodeStage | null>(null)
  const [drawn, setDrawn] = useState(false)
  const { motion, revision } = useDotzy()
  const code = useMemo(() => (value ? codeOf(value, correction) : null), [value, correction])
  const paths = useMemo(() => code && pathsOf(code), [code])
  const latest = useRef({ code, motion })
  latest.current = { code, motion }
  const has = code !== null

  // Before the first paint, or the plain code would flash before the dots arrive.
  useLayoutEffect(() => {
    const box = panel.current
    // A browser that cannot draw keeps the plain code.
    if (!has || !live || !box || !canvas.current?.getContext('2d')) return
    const draw = () => {
      const { code } = latest.current
      if (code && box.clientWidth > 0) setDrawn(made.draw(code, box.clientWidth))
    }
    const made = new CodeStage(canvas.current, latest.current.motion, wasThere, draw)
    stage.current = made
    const observer = new ResizeObserver(draw)
    observer.observe(box)
    draw()
    return () => {
      observer.disconnect()
      made.destroy()
      stage.current = null
      setDrawn(false)
    }
  }, [has, live, wasThere])

  useEffect(() => stage.current?.setMotion(motion), [motion])
  useEffect(() => stage.current?.refresh(revision), [revision])
  useEffect(() => {
    const width = panel.current?.clientWidth
    if (code && width && stage.current) setDrawn(stage.current.draw(code, width))
  }, [code])

  const all = {
    ...rest,
    ref: panel,
    className: className ? `dz-qr-code ${className}` : 'dz-qr-code',
    style: { '--dz-qr-size': `${size}px`, ...style } as CSSProperties,
  }
  if (!code || !paths)
    return (
      <div {...all} data-state={value ? 'failed' : 'empty'}>
        {value ? <Wire className="dz-qr-code-wire" signal="failed" options={BROKEN} /> : null}
        <span role="status">{value ? tooLongText : emptyText}</span>
      </div>
    )
  const side = code.size + 2 * QUIET
  return (
    <div {...all} role="img" aria-label={label} data-drawn={drawn || undefined}>
      {/* For pages without scripts, and for paper, where it stays sharp. */}
      <svg viewBox={`0 0 ${side} ${side}`} aria-hidden="true">
        <path d={paths.corners} fill="currentColor" fillRule="evenodd" />
        <path d={paths.dots} stroke="currentColor" strokeWidth={PRINTED} strokeLinecap="round" />
      </svg>
      {live ? <canvas ref={canvas} /> : null}
    </div>
  )
}
