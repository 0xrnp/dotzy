import { type ComponentPropsWithoutRef, type RefObject, useEffect, useRef } from 'react'
import type { Signal } from '../engine/signal'
import type { Tone, WireOptions } from '../engine/wire'
import { useDotzy } from '../look/provider'
import type { WireBeamSide } from './path'
import { type BeamStage, stageOf } from './stage'
import './wire-beam.css'

/** A ref of an element, or its id. */
export type WireBeamTarget = RefObject<Element | null> | string

export interface WireBeamProps
  extends Omit<ComponentPropsWithoutRef<'span'>, 'children' | 'color'> {
  /** Where it starts: a ref, or an id. */
  from: WireBeamTarget
  /** Where it ends: a ref, or an id. */
  to: WireBeamTarget
  signal?: Signal | undefined
  /** Lit share from 0 to 1, when the length is known. */
  value?: number | undefined
  /** Lit share per second. Eases when left out. */
  rate?: number | undefined
  /**
   * Its own colour: one of the theme, such as `good`, or any CSS colour. A wire that is strained or
   * broken keeps the colour of that.
   */
  color?: Tone | undefined
  /** A second wire runs back beside it. */
  both?: boolean | undefined
  /** The side it leaves from. Left out, it is the one that looks at the other element. */
  fromSide?: WireBeamSide | undefined
  /** The side it arrives at. */
  toSide?: WireBeamSide | undefined
  /** How round it is: 0 is a straight line, 1 the curve of a `WireGraph`, more goes further out. */
  curve?: number | undefined
  /** What it says, in words, for those who cannot see it. Leave it out if the page says it anyway. */
  label?: string | undefined
  options?: Partial<WireOptions> | undefined
}

const find = (target: WireBeamTarget): Element | null =>
  typeof target === 'string' ? document.getElementById(target) : target.current

/** Finite, and not so round that it leaves the page. */
const bowOf = (curve: number) => (Number.isFinite(curve) ? Math.min(4, Math.max(0, curve)) : 1)

/**
 * A wire between any two elements. Put it into the positioned box that both are in. It follows them
 * when they move, and never takes a press. The box may be scaled or zoomed, but not rotated: there
 * the wire misses its elements and does not follow them.
 */
export function WireBeam({
  from,
  to,
  signal = 'idle',
  value,
  rate = 0,
  color,
  both = false,
  fromSide,
  toSide,
  curve = 1,
  label,
  options,
  className,
  ...rest
}: WireBeamProps) {
  const sheet = useRef<HTMLSpanElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const held = useRef<{ stage: BeamStage; key: object } | null>(null)
  const { motion, revision } = useDotzy()
  const beam = {
    from: () => find(from),
    to: () => find(to),
    fromSide,
    toSide,
    bow: bowOf(curve),
    both,
    signal,
    value,
    rate,
    color,
    options,
  }
  const latest = useRef({ beam, motion, revision })
  latest.current = { beam, motion, revision }

  useEffect(() => {
    if (!sheet.current || !canvas.current) return
    const element = sheet.current
    const sheetOf = { element, canvas: canvas.current }
    const key = {}
    const join = () => {
      const around = element.offsetParent
      if (held.current || !(around instanceof HTMLElement)) return
      const stage = stageOf(around)
      const { beam, motion, revision } = latest.current
      held.current = { stage, key }
      stage.join(key, sheetOf, beam)
      stage.setMotion(motion)
      stage.refresh(revision)
    }
    join()
    // A page that hides it does not say which box it is in. It gets a size when it is shown.
    const shown = held.current ? null : new ResizeObserver(join)
    shown?.observe(element)
    return () => {
      shown?.disconnect()
      held.current?.stage.leave(key)
      held.current = null
    }
  }, [])

  useEffect(() => held.current?.stage.setMotion(motion), [motion])
  useEffect(() => held.current?.stage.refresh(revision), [revision])
  // After every render, because refs do not say when they hold another element.
  useEffect(() => held.current?.stage.show(held.current.key, latest.current.beam))

  return (
    <span
      {...rest}
      ref={sheet}
      data-signal={signal}
      className={className ? `dz-wire-beam ${className}` : 'dz-wire-beam'}
    >
      {label ? <span className="dz-hidden">{label}</span> : null}
      <span aria-hidden="true">
        <canvas ref={canvas} />
      </span>
    </span>
  )
}
