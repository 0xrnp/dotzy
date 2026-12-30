import { memo, type PointerEvent, useRef, useState } from 'react'
import { Wire } from '../wire'
import { type DrawnSignature, inkOf, lettersOf, type Signature, TYPED } from './signature'
import { limit, reframe, Stroke } from './thin'

interface PadProps {
  signature: Signature | null
  /** The same as text. A stroke that began on another value is forgotten. */
  written: string
  typing: boolean
  disabled: boolean
  wrong: boolean
  onDraw: (next: DrawnSignature) => void
}

interface Drawing {
  pointer: number
  of: string
  before: DrawnSignature
  stroke: Stroke
}

const WIRE = { sag: 3, every: 70, still: true } as const

const Strokes = memo(({ strokes }: { strokes: DrawnSignature['strokes'] }) =>
  inkOf(strokes).map(({ weight, d }) => <path key={weight} strokeWidth={weight} d={d} />),
)

function Name({ name }: { name: string }) {
  const { size, length } = lettersOf(name)
  return (
    <text
      className="dz-signature-letters"
      x={TYPED.width / 2}
      y={TYPED.line}
      fontSize={size}
      textLength={length}
      lengthAdjust={length ? 'spacingAndGlyphs' : undefined}
    >
      {name}
    </text>
  )
}

/** Every place between two events, where the browser tells them. */
function placesOf({ nativeEvent }: PointerEvent) {
  const between = nativeEvent.getCoalescedEvents?.() ?? []
  return between.length > 0 ? between : [nativeEvent]
}

export function Pad({ signature, written, typing, disabled, wrong, onDraw }: PadProps) {
  const svg = useRef<SVGSVGElement>(null)
  const drawing = useRef<Drawing>(undefined)
  const [, draw] = useState(0)
  if (drawing.current && (disabled || typing || drawing.current.of !== written)) {
    drawing.current = undefined
  }
  const now = drawing.current

  const add = (event: PointerEvent) => {
    const box = svg.current?.getBoundingClientRect()
    if (!drawing.current || !box?.width) return
    const { before, stroke } = drawing.current
    // The pad can be scaled by the page, or change its size while a finger is on it.
    const scale = before.width / box.width
    for (const { clientX, clientY, pressure, pointerType } of placesOf(event)) {
      const press = pointerType === 'pen' ? pressure : undefined
      stroke.add((clientX - box.left) * scale, (clientY - box.top) * scale, press)
    }
    draw((n) => n + 1)
  }

  const start = (event: PointerEvent<HTMLElement>) => {
    if (disabled || typing || event.button !== 0) return
    // A second finger does nothing. But a hand can lie on the screen before its pen does.
    if (drawing.current && event.pointerType !== 'pen') return
    const box = svg.current?.getBoundingClientRect()
    if (!box?.width || !box.height) return
    event.currentTarget.setPointerCapture(event.pointerId)
    const size = { width: Math.round(box.width), height: Math.round(box.height) }
    const before: DrawnSignature =
      signature?.kind === 'drawn'
        ? reframe(signature, box.width / box.height)
        : { kind: 'drawn', ...size, strokes: [] }
    drawing.current = { pointer: event.pointerId, of: written, before, stroke: new Stroke() }
    add(event)
  }

  const end = (event: PointerEvent) => {
    const done = drawing.current
    if (done?.pointer !== event.pointerId) return
    drawing.current = undefined
    done.stroke.settle()
    draw((n) => n + 1)
    onDraw({ ...done.before, strokes: limit([...done.before.strokes, done.stroke.points]) })
  }

  const drawn = now?.before ?? (signature?.kind === 'drawn' ? signature : undefined)
  const { width, height } = drawn ?? TYPED
  return (
    <div
      className="dz-signature-pad"
      data-typed={typing || undefined}
      onPointerDown={start}
      onPointerMove={(event) => {
        if (drawing.current?.pointer === event.pointerId) add(event)
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <Wire
        className="dz-signature-line"
        signal={wrong ? 'strained' : now ? 'lit' : 'idle'}
        options={WIRE}
      />
      <svg ref={svg} viewBox={`0 0 ${width} ${height}`} aria-hidden="true">
        {drawn ? <Strokes strokes={drawn.strokes} /> : null}
        {now ? <Strokes strokes={[now.stroke.points]} /> : null}
        {signature?.kind === 'typed' ? <Name name={signature.name} /> : null}
      </svg>
    </div>
  )
}
