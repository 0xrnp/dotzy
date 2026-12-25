import {
  type ComponentPropsWithoutRef,
  type PointerEvent,
  use,
  useEffect,
  useId,
  useRef,
} from 'react'
import { CanvasContext } from './canvas'
import { type Box, union } from './geometry'

export interface CanvasMinimapProps
  extends Omit<ComponentPropsWithoutRef<'button'>, 'children' | 'color'> {}

const KEYS: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
const STRIDE = 120
const EMPTY: Box = { x: 0, y: 0, width: 1, height: 1 }

const rects = (boxes: readonly Box[]) =>
  boxes
    .map(({ x, y, width, height }) => {
      const [w, h] = [Math.round(width), Math.round(height)]
      return `M${Math.round(x)} ${Math.round(y)}h${w}v${h}h${-w}z`
    })
    .join('')

/** All of the canvas, small, with a frame around the part that is shown. */
export function CanvasMinimap({
  className,
  onKeyDown,
  onPointerDown,
  onPointerMove,
  onClick,
  ...rest
}: CanvasMinimapProps) {
  const id = useId()
  const { stage, text } = use(CanvasContext) ?? {}
  const svg = useRef<SVGSVGElement>(null)
  const all = useRef<SVGPathElement>(null)
  const near = useRef<SVGPathElement>(null)
  const frame = useRef<SVGRectElement>(null)

  useEffect(() => {
    if (!stage) return
    let drawn = ''
    return stage.follow(() => {
      const { nodes, shown, still } = stage.overview()
      // Many nodes on the way somewhere are drawn once they are there.
      const next = still || nodes.length < 100 ? rects(nodes) : drawn
      if (next !== drawn) {
        drawn = next
        all.current?.setAttribute('d', next)
      }
      near.current?.setAttribute('d', rects(nodes.filter((node) => node.near)))
      // A little room, so that the frame is not cut off when everything is in view.
      const { x, y, width, height } = union([...nodes, shown]) ?? EMPTY
      const pad = Math.max(width, height) * 0.03
      svg.current?.setAttribute(
        'viewBox',
        `${x - pad} ${y - pad} ${width + 2 * pad} ${height + 2 * pad}`,
      )
      for (const key of ['x', 'y', 'width', 'height'] as const)
        frame.current?.setAttribute(key, String(shown[key]))
    })
  }, [stage])

  if (!stage || !text) return null

  /** Puts what is under the pointer in the middle of the window. */
  const goTo = ({ clientX, clientY }: PointerEvent, glide: boolean) => {
    const matrix = svg.current?.getScreenCTM()?.inverse()
    if (matrix) stage.centre(new DOMPoint(clientX, clientY).matrixTransform(matrix), glide)
  }
  return (
    <>
      <button
        {...rest}
        type="button"
        className={className ? `dz-canvas-minimap ${className}` : 'dz-canvas-minimap'}
        aria-label={text.overview}
        aria-describedby={id}
        onPointerDown={(event) => {
          onPointerDown?.(event)
          event.currentTarget.setPointerCapture(event.pointerId)
          goTo(event, true)
        }}
        onPointerMove={(event) => {
          onPointerMove?.(event)
          if (event.currentTarget.hasPointerCapture(event.pointerId)) goTo(event, false)
        }}
        onClick={(event) => {
          onClick?.(event)
          // A pointer has already moved the view. This is a key, a voice or a screen reader.
          if (event.detail === 0) stage.fit()
        }}
        onKeyDown={(event) => {
          onKeyDown?.(event)
          const [dx, dy] = KEYS[event.key] ?? []
          if (dx === undefined || dy === undefined) return
          event.preventDefault()
          stage.pan(dx * STRIDE, dy * STRIDE, true)
        }}
      >
        <svg ref={svg} viewBox="0 0 1 1" aria-hidden="true">
          <path ref={all} />
          <path ref={near} data-near="" />
          <rect ref={frame} />
        </svg>
      </button>
      <span id={id} className="dz-hidden">
        {text.overviewHelp}
      </span>
    </>
  )
}
