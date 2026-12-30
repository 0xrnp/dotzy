import { type ChangeEvent, type KeyboardEvent, type PointerEvent, type Ref, useRef } from 'react'
import { Wire } from '../wire'
import { type CropArea, type Limits, moved, resized, type Side } from './area'

export interface FrameWords {
  move: string
  topLeft: string
  topRight: string
  bottomLeft: string
  bottomRight: string
  place: (left: string, top: string) => string
  size: (width: string, height: string) => string
}

interface FrameProps {
  /** The hidden slider that moves all of it. */
  ref: Ref<HTMLInputElement>
  area: CropArea
  limits: Limits
  words: FrameWords
  percent: (share: number) => string
  round: boolean
  disabled: boolean
  wrong: boolean
  /** Someone is changing it now. */
  held: boolean
  focused: boolean
  onHold: (held: boolean) => void
  onFocus: (focused: boolean) => void
  onArea: (next: CropArea) => void
}

type Grip = readonly [Side, Side]
interface Drag {
  pointer: number
  from: readonly [number, number]
  area: CropArea
  grip: Grip
}

const WIRE = { taper: false, swell: 0.3, sag: 3, every: 60, still: true } as const
const EDGES: readonly Grip[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
]
const CORNERS = [
  ['topLeft', -1, -1],
  ['topRight', 1, -1],
  ['bottomLeft', -1, 1],
  ['bottomRight', 1, 1],
] as const
const KEYS: Partial<Record<string, readonly [number, number]>> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
}
const STEP = 0.01
const BIG_STEP = 0.1
const whole = (share: number) => Math.round(share * 100)
const sideOf = (text: string | undefined) => Math.sign(Number(text ?? 0)) as Side

/** The chosen part, with what holds it. It lies over the picture and has shares of its size. */
export function Frame({
  ref,
  area,
  limits,
  words,
  percent,
  round,
  disabled,
  wrong,
  held,
  focused,
  onHold,
  onFocus,
  onArea,
}: FrameProps) {
  const drag = useRef<Drag>(undefined)

  /** Where the pointer is on the picture, whatever its size is now. */
  const placeOf = (event: PointerEvent<HTMLElement>) => {
    const picture = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!picture?.width || !picture.height) return undefined
    return [
      (event.clientX - picture.left) / picture.width,
      (event.clientY - picture.top) / picture.height,
    ] as const
  }
  const grab = (event: PointerEvent<HTMLElement>) => {
    const from = placeOf(event)
    // A second finger does nothing.
    if (drag.current && drag.current.pointer !== event.pointerId) return
    if (disabled || event.button !== 0 || !from) return
    const target = event.target as HTMLElement
    const part = target.closest<HTMLElement>('[data-x]') ?? event.currentTarget
    // The press would take the focus away again.
    event.preventDefault()
    target.setPointerCapture(event.pointerId)
    const slider = part.querySelector('input') ?? event.currentTarget.querySelector('input')
    slider?.focus({ preventScroll: true })
    const grip = [sideOf(part.dataset.x), sideOf(part.dataset.y)] as const
    drag.current = { pointer: event.pointerId, from, area, grip }
    onHold(true)
  }
  const pull = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current
    const at = now?.pointer === event.pointerId ? placeOf(event) : undefined
    if (!now || !at || disabled) return
    // It was let go of where no browser could tell, such as outside the window.
    if (event.buttons === 0) return release(event)
    // From where it began, so that it comes back with the hand from beyond a side.
    const by = [at[0] - now.from[0], at[1] - now.from[1]] as const
    const isMove = now.grip[0] === 0 && now.grip[1] === 0
    onArea(isMove ? moved(now.area, ...by) : resized(now.area, now.grip, by, limits))
  }
  const release = (event: PointerEvent) => {
    if (drag.current?.pointer !== event.pointerId) return
    drag.current = undefined
    onHold(false)
  }

  /** By a key, or by a screen reader that changes the slider itself. */
  const step = (grip: Grip, dx: number, dy: number) => {
    const { slope } = limits
    if (grip[0] === 0) return onArea(moved(area, dx, dy))
    const turn = grip[0] * grip[1]
    const by = !slope ? [dx, dy] : dx !== 0 ? [dx, dx * turn * slope] : [(dy * turn) / slope, dy]
    onArea(resized(area, grip, [by[0] ?? 0, by[1] ?? 0], limits))
  }
  const slider = (grip: Grip, name: string, x: number, y: number, more = '') => ({
    type: 'range',
    className: 'dz-hidden',
    min: 0,
    max: 100,
    disabled,
    'aria-label': name,
    'aria-valuetext': words.place(percent(x), percent(y)) + more,
    value: whole(x),
    onChange: (event: ChangeEvent<HTMLInputElement>) =>
      step(grip, (event.currentTarget.valueAsNumber - whole(x)) / 100, 0),
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      const way = KEYS[event.key]
      if (!way || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      const far = event.shiftKey ? BIG_STEP : STEP
      onHold(true)
      step(grip, way[0] * far, way[1] * far)
      // A picture that is much wider or higher than its place scrolls, and this part stays in sight.
      const part = event.currentTarget.parentElement
      requestAnimationFrame(() => part?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' }))
    },
    onKeyUp: () => onHold(false),
    onFocus: () => onFocus(true),
    onBlur: () => {
      onFocus(false)
      if (!drag.current) onHold(false)
    },
  })

  const { x, y, width, height } = area
  const signal = wrong ? 'strained' : held || focused ? 'lit' : 'idle'
  return (
    <div
      className="dz-crop-area"
      data-round={round || undefined}
      data-held={held || undefined}
      style={{
        left: `${x * 100}%`,
        top: `${y * 100}%`,
        width: `${width * 100}%`,
        height: `${height * 100}%`,
      }}
      onPointerDown={grab}
      onPointerMove={pull}
      onPointerUp={release}
      onPointerCancel={release}
      onLostPointerCapture={release}
    >
      <input
        {...slider([0, 0], words.move, x, y, `, ${words.size(percent(width), percent(height))}`)}
        ref={ref}
      />
      <div className="dz-crop-thirds" />
      {EDGES.map(([a, b]) => (
        <div key={`${a} ${b}`} className="dz-crop-edge" data-x={a} data-y={b}>
          <Wire
            className="dz-crop-wire"
            signal={signal}
            value={wrong && (held || focused) ? 1 : undefined}
            options={WIRE}
          />
        </div>
      ))}
      {CORNERS.map(([name, a, b]) => (
        <div key={name} className="dz-crop-corner" data-x={a} data-y={b}>
          <input {...slider([a, b], words[name], a > 0 ? x + width : x, b > 0 ? y + height : y)} />
        </div>
      ))}
    </div>
  )
}
