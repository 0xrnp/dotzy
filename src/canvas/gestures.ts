import { type Heading, nextIn } from './geometry'
import { groupStop, nodeStop, type Stage, type Stop } from './stage'

interface GestureHandlers {
  selected: () => readonly string[]
  /** `more` adds it to what is chosen, or takes it out. */
  press: (id: string, more: boolean) => void
  toggle: (group: string) => void
  clear: () => void
  current: (stop: Stop) => void
  moved: (id: string, x: number, y: number) => void
  hint: (kind: 'wheel' | 'touch') => void
}

const HEADINGS: Partial<Record<string, readonly [Heading, number, number]>> = {
  ArrowLeft: ['left', -1, 0],
  ArrowRight: ['right', 1, 0],
  ArrowUp: ['up', 0, -1],
  ArrowDown: ['down', 0, 1],
}
/** What Safari sends for two fingers on a trackpad, where others send a wheel with Ctrl. */
interface TrackpadPinch extends MouseEvent {
  /** How far the fingers are apart, next to how far they were at the start. */
  scale: number
}
/** Pixels a press may wander before it is a drag. */
const SLOP = 4
/** Pixels that an arrow key moves the view. */
const STRIDE = 80
const TYPES = 'input, textarea, select, [contenteditable]:not([contenteditable="false"])'

/** Controls and other things that lie over the canvas have their own keys and presses. */
const isOver = (target: Element) => target.closest('[data-dz-over]') !== null

function stopAt(target: Element | null): Stop | null {
  const id = target?.closest<HTMLElement>('[data-dz-node]')?.dataset.dzNode
  if (id !== undefined) return nodeStop(id)
  const group = target?.closest<HTMLElement>('[data-dz-group]')?.dataset.dzGroup
  return group === undefined ? null : groupStop(group)
}

/** The part of a stop that takes the focus. */
const gripOf = (element: HTMLElement) =>
  element.querySelector<HTMLElement>(':scope > [data-dz-grip]') ?? element

/** Turns pointers, wheels and keys on the canvas into movement. */
export function listen(root: HTMLElement, stage: Stage, handlers: GestureHandlers): () => void {
  const all = new AbortController()
  const options = { signal: all.signal }
  const pointers = new Map<string, { x: number; y: number }>()
  let action: {
    kind: 'pan' | 'move'
    pointer: number
    x: number
    y: number
    moved: boolean
  } | null = null
  /** The next click is the end of a drag, not a press. */
  let swallow = false
  let space = false
  const at = ({ clientX, clientY }: MouseEvent) => {
    const { left, top } = root.getBoundingClientRect()
    return { x: clientX - left - root.clientLeft, y: clientY - top - root.clientTop }
  }
  const entered = () => root.contains(document.activeElement)
  /** The middle of two fingers and how far they are apart. */
  const pinch = () => {
    const [a, b] = [...pointers.values()]
    if (!a || !b) return null
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, far: Math.hypot(a.x - b.x, a.y - b.y) }
  }
  const finish = (keep: boolean) => {
    if (action?.kind === 'move') stage.drop(keep && action.moved)
    delete root.dataset.panning
    action = null
  }

  root.addEventListener(
    'wheel',
    (event) => {
      const { deltaX, deltaY, ctrlKey, metaKey, deltaMode, target } = event
      if (target instanceof Element && isOver(target)) return
      const line = deltaMode === 1 ? 16 : 1
      if (ctrlKey || metaKey) {
        event.preventDefault()
        const by = Math.max(-60, Math.min(60, deltaY * line))
        stage.zoomTo(stage.aim.zoom * Math.exp(-by * 0.01), at(event), false)
      } else if (entered()) {
        event.preventDefault()
        // A mouse with one wheel goes sideways with Shift, and some browsers leave that to the page.
        const sideways = event.shiftKey && deltaX === 0
        stage.pan((sideways ? deltaY : deltaX) * line, (sideways ? 0 : deltaY) * line)
      } else handlers.hint('wheel')
    },
    { ...options, passive: false },
  )

  let zoomed = 1
  const spread = (event: Event) => {
    if (event.target instanceof Element && isOver(event.target)) return
    event.preventDefault()
    // An iPhone sends these as well, and its fingers are followed below.
    if (pointers.size > 0) return
    if (event.type === 'gesturestart') zoomed = stage.aim.zoom
    else {
      const pinched = event as TrackpadPinch
      stage.zoomTo(zoomed * pinched.scale, at(pinched), false)
    }
  }
  root.addEventListener('gesturestart', spread, { ...options, passive: false })
  root.addEventListener('gesturechange', spread, { ...options, passive: false })

  root.addEventListener(
    'pointerdown',
    (event) => {
      const { target, pointerId, pointerType, button } = event
      swallow = false
      if (!(target instanceof Element) || isOver(target)) return
      const point = at(event)
      if (pointerType === 'touch') {
        pointers.set(String(pointerId), point)
        if (pointers.size === 2) {
          finish(false)
          for (const id of pointers.keys()) root.setPointerCapture?.(Number(id))
          return
        }
        // One finger scrolls the page, until the canvas has been entered.
        if (!entered()) return
      }
      if (action) {
        if (action.pointer !== pointerId) return
        finish(false)
      }
      const stop = stopAt(target)
      const inner = target.closest('a, button, input, select, textarea')
      const isGrip = inner?.matches('[data-dz-grip], [data-dz-group]') ?? true
      const pans = button === 1 || (button === 0 && (space || !stop))
      if (pans) event.preventDefault()
      if (pans && button === 0) root.focus({ preventScroll: true })
      if (!pans && (button !== 0 || !isGrip)) return
      action = { kind: pans ? 'pan' : 'move', pointer: pointerId, ...point, moved: false }
      if (action.kind === 'pan' || !stop) return
      const id = stop.slice(stop.indexOf(' ') + 1)
      const chosen = handlers.selected()
      const ids = stop === groupStop(id) ? stage.membersOf(id) : chosen.includes(id) ? chosen : [id]
      const [lead] = stop === groupStop(id) ? ids : [id]
      if (lead === undefined || !stage.grab(ids, lead)) action = null
    },
    options,
  )

  // The page may take one finger, which `touch-action` allows, but never two.
  const keepTwo = (event: TouchEvent) => {
    const { target, touches, cancelable } = event
    const isOurs = target instanceof Element && !isOver(target)
    if (isOurs && touches.length > 1 && cancelable) event.preventDefault()
  }
  root.addEventListener('touchstart', keepTwo, { ...options, passive: false })
  root.addEventListener('touchmove', keepTwo, { ...options, passive: false })

  // On the window, because a drag may leave the canvas.
  addEventListener(
    'pointermove',
    (event) => {
      const point = at(event)
      const key = String(event.pointerId)
      if (pointers.has(key)) {
        const before = pinch()
        pointers.set(key, point)
        const after = pinch()
        if (before && after) {
          stage.pan(before.x - after.x, before.y - after.y)
          stage.zoomTo((stage.aim.zoom * after.far) / (before.far || 1), after, false)
          return
        }
      }
      if (action?.pointer !== event.pointerId) return
      const [dx, dy] = [point.x - action.x, point.y - action.y]
      if (!action.moved) {
        if (Math.hypot(dx, dy) < SLOP) return
        action.moved = true
        if (action.kind === 'pan') root.dataset.panning = ''
      }
      if (action.kind === 'move') stage.drag(dx, dy)
      else {
        stage.pan(-dx, -dy)
        action = { ...action, ...point }
      }
    },
    options,
  )
  const lift = (event: PointerEvent, keep: boolean) => {
    const touched = pointers.delete(String(event.pointerId))
    // The browser took the finger to scroll the page.
    if (touched && !keep && pointers.size === 0 && !entered()) handlers.hint('touch')
    if (action?.pointer !== event.pointerId) return
    swallow = action.moved
    finish(keep)
  }
  addEventListener('pointerup', (event) => lift(event, true), options)
  addEventListener('pointercancel', (event) => lift(event, false), options)

  root.addEventListener(
    'click',
    (event) => {
      if (!swallow) return
      swallow = false
      // After a drag that ended outside there is no click. This one is from a key, or a voice.
      if (event.detail === 0) return
      event.preventDefault()
      event.stopPropagation()
    },
    { ...options, capture: true },
  )
  root.addEventListener(
    'click',
    ({ target, shiftKey, ctrlKey, metaKey }) => {
      if (!(target instanceof Element) || isOver(target)) return
      const group = target.closest<HTMLElement>('[data-dz-group]')?.dataset.dzGroup
      if (group !== undefined) {
        handlers.toggle(group)
        return
      }
      const node = target.closest<HTMLElement>('[data-dz-node]')
      if (!node) {
        stage.calm()
        handlers.clear()
        return
      }
      const inner = target.closest('a, button, input, select, textarea, label')
      if (inner && node.contains(inner) && !inner.matches('[data-dz-grip]')) return
      handlers.press(node.dataset.dzNode ?? '', shiftKey || ctrlKey || metaKey)
    },
    options,
  )

  root.addEventListener(
    'pointerover',
    ({ target, pointerType }) => {
      if (pointerType === 'touch' || action || !(target instanceof Element)) return
      stage.point(isOver(target) ? null : stopAt(target))
    },
    options,
  )
  root.addEventListener('pointerleave', () => stage.point(null), options)

  root.addEventListener(
    'focusin',
    ({ target }) => {
      if (!(target instanceof HTMLElement)) return
      const stop = isOver(target) ? null : stopAt(target)
      if (stop) handlers.current(stop)
      const byKey = stop !== null && target.matches(':focus-visible')
      stage.focus(byKey ? stop : null)
      if (byKey) stage.bringIntoView(stop)
    },
    options,
  )
  root.addEventListener(
    'focusout',
    ({ relatedTarget }) => {
      space = false
      if (!(relatedTarget instanceof Node && root.contains(relatedTarget))) stage.focus(null)
    },
    options,
  )

  root.addEventListener(
    'keydown',
    (event) => {
      const { target, key } = event
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return
      if (!(target instanceof HTMLElement) || isOver(target)) return
      const stop = stopAt(target)
      const here = stop ? stage.stops().get(stop) : undefined
      const grip = here ? gripOf(here.element) : null
      if (key === 'Escape') {
        if (action) finish(false)
        else if (grip && grip !== target) grip.focus({ preventScroll: true })
        else if (handlers.selected().length > 0) handlers.clear()
        else return
        event.preventDefault()
        event.stopPropagation()
        return
      }
      if (target.matches(TYPES)) return
      const done = () => event.preventDefault()
      if (key === ' ') {
        space = true
        if (target === root) done()
      } else if (key === '+' || key === '=') {
        done()
        stage.zoomTo(stage.aim.zoom * 1.3)
      } else if (key === '-' || key === '_') {
        done()
        stage.zoomTo(stage.aim.zoom / 1.3)
      } else if (key === '0') {
        done()
        stage.fit()
      } else if (key === 'PageUp' || key === 'PageDown') {
        done()
        stage.pan(0, (key === 'PageUp' ? -0.8 : 0.8) * root.clientHeight, true)
      }
      const [heading, dx, dy] = HEADINGS[key] ?? []
      if (!heading || dx === undefined || dy === undefined) return
      if (!here || !stop) {
        done()
        stage.pan(dx * STRIDE, dy * STRIDE, true)
        return
      }
      // A slider or a list inside a node needs its arrow keys.
      if (target !== grip) return
      done()
      const id = stop.slice(stop.indexOf(' ') + 1)
      if (event.shiftKey) {
        const chosen = handlers.selected()
        const isGroup = stop === groupStop(id)
        const ids = isGroup ? stage.membersOf(id) : [id, ...chosen.filter((one) => one !== id)]
        const to = stage.nudge(isGroup || chosen.includes(id) ? ids : [id], dx, dy)
        if (to) handlers.moved(stop, to.x, to.y)
        stage.bringIntoView(stop)
        return
      }
      const others = [...stage.stops()].filter(([other]) => other !== stop)
      const next = nextIn(
        heading,
        here.box,
        others.map(([other, { box }]) => [other, box] as const),
      )
      const element = next && stage.stops().get(next)?.element
      if (element) gripOf(element).focus({ preventScroll: true })
    },
    options,
  )
  root.addEventListener(
    'keyup',
    ({ key }) => {
      if (key === ' ') space = false
    },
    options,
  )
  return () => all.abort()
}
