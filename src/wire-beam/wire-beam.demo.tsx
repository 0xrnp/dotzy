import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from 'react'
import type { Demo } from '../../site/demo'
import { Button } from '../button'
import type { Signal } from '../engine'
import { WireBeam } from '.'

type Health = 'fine' | 'gone' | 'back'

const words: Record<Health, string> = {
  fine: 'every minute',
  gone: 'does not answer',
  back: 'coming back',
}
const signals: Record<Health, Signal> = { fine: 'live', gone: 'failed', back: 'busy' }

const STEPS: Record<string, readonly [x: number, y: number]> = {
  ArrowLeft: [-16, 0],
  ArrowRight: [16, 0],
  ArrowUp: [0, -16],
  ArrowDown: [0, 16],
}

/** Something to take and move inside its box, with the pointer or the arrow keys. */
function useDrag() {
  const [[x, y], setAt] = useState<readonly [number, number]>([0, 0])
  const start = useRef<readonly [number, number] | null>(null)
  const move = (element: HTMLElement, left: number, top: number) => {
    const { offsetLeft, offsetTop, offsetWidth, offsetHeight, offsetParent } = element
    const within = (n: number, before: number, room: number) =>
      Math.min(room - before, Math.max(-before, n))
    setAt([
      within(left, offsetLeft, (offsetParent?.clientWidth ?? 0) - offsetWidth),
      within(top, offsetTop, (offsetParent?.clientHeight ?? 0) - offsetHeight),
    ])
  }
  return {
    style: { transform: `translate(${x}px, ${y}px)`, touchAction: 'none', cursor: 'grab' },
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId)
      start.current = [event.clientX - x, event.clientY - y]
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!start.current) return
      const [left, top] = start.current
      move(event.currentTarget, event.clientX - left, event.clientY - top)
    },
    onLostPointerCapture: () => {
      start.current = null
    },
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      const step = STEPS[event.key]
      if (!step || event.altKey || event.ctrlKey || event.metaKey) return
      event.preventDefault()
      move(event.currentTarget, x + step[0], y + step[1])
    },
  }
}

const name = { padding: '4px 8px', textAlign: 'center' } as const
const quiet = { color: 'var(--dz-quiet)', fontSize: 14 } as const

function Saturday() {
  const [tides, setTides] = useState<Health>('fine')
  const weather = useRef<HTMLDivElement>(null)
  const tide = useRef<HTMLDivElement>(null)
  const calendar = useRef<HTMLDivElement>(null)
  const plan = useRef<HTMLButtonElement>(null)
  const route = useRef<HTMLDivElement>(null)
  const message = useRef<HTMLDivElement>(null)
  const drag = useDrag()

  useEffect(() => {
    if (tides === 'fine') return
    const timer = setTimeout(() => setTides(tides === 'gone' ? 'back' : 'fine'), 3200)
    return () => clearTimeout(timer)
  }, [tides])

  const works = tides === 'fine'
  return (
    <div style={{ width: '100%' }}>
      <div
        style={{ position: 'relative', display: 'grid', gap: 84, padding: '8px 0', width: '100%' }}
      >
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))' }}>
          <div style={{ display: 'grid', justifyItems: 'center' }}>
            <div ref={weather} style={name}>
              weather
              <div style={quiet}>every hour</div>
            </div>
          </div>
          <div style={{ display: 'grid', justifyItems: 'center' }}>
            <div ref={tide} style={name}>
              tides
              <div style={{ ...quiet, color: tides === 'gone' ? 'var(--dz-hot)' : quiet.color }}>
                {words[tides]}
              </div>
            </div>
          </div>
          <div style={{ display: 'grid', justifyItems: 'center' }}>
            <div ref={calendar} style={name}>
              calendar
              <div style={quiet}>two free days</div>
            </div>
          </div>
        </div>

        <button
          ref={plan}
          type="button"
          aria-label="Plan for Saturday. Drag it, or move it with the arrow keys."
          {...drag}
          style={{
            ...drag.style,
            justifySelf: 'center',
            padding: '14px 22px',
            border: '1.5px solid var(--dz-ink)',
            borderRadius: 0,
            outlineColor: 'var(--dz-accent)',
            outlineOffset: 3,
            background: 'var(--dz-ground)',
            color: 'inherit',
            font: 'inherit',
          }}
        >
          <b>plan for Saturday</b>
          <div style={quiet}>{works ? 'drag me' : 'guessing the tide'}</div>
        </button>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))' }}>
          <div style={{ display: 'grid', justifyItems: 'center' }}>
            <div ref={route} style={name}>
              route
              <div style={quiet}>{works ? '14 miles' : 'waits'}</div>
            </div>
          </div>
          <div style={{ display: 'grid', justifyItems: 'center' }}>
            <div ref={message} style={name}>
              note to Ida
              <div style={quiet}>sent</div>
            </div>
          </div>
        </div>

        <WireBeam from={weather} to={plan} signal="live" />
        <WireBeam from={tide} to={plan} signal={signals[tides]} />
        <WireBeam from={calendar} to={plan} signal="live" />
        <WireBeam from={plan} to={route} signal={works ? 'live' : 'strained'} />
        <WireBeam from={plan} to={message} signal="done" color="good" />
      </div>
      <Button variant="quiet" disabled={!works} onClick={() => setTides('gone')}>
        Unplug the tides
      </Button>
    </div>
  )
}

const orders = [
  'two rye loaves',
  'oat milk',
  'a birthday cake',
  'six eggs',
  'coffee, ground',
  'pears',
  'a very long list of small things for a picnic',
  'candles',
  'butter',
]

function Orders() {
  const [chosen, setChosen] = useState(2)
  return (
    <div
      style={{
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 72,
        width: '100%',
      }}
    >
      <ul
        style={{
          flex: '0 1 260px',
          height: 200,
          margin: 0,
          padding: 0,
          overflowY: 'auto',
          listStyle: 'none',
        }}
      >
        {orders.map((order, i) => (
          <li key={order}>
            <button
              id={`beam-order-${i}`}
              type="button"
              aria-pressed={i === chosen}
              onClick={() => setChosen(i)}
              style={{
                padding: '8px 10px',
                width: '100%',
                border: 0,
                background: 'none',
                color: i === chosen ? 'var(--dz-ink)' : 'var(--dz-quiet)',
                font: 'inherit',
                fontWeight: i === chosen ? 650 : 'inherit',
                textAlign: 'start',
                cursor: 'pointer',
              }}
            >
              {order}
            </button>
          </li>
        ))}
      </ul>
      <div id="beam-bicycle" style={{ padding: 10 }}>
        <b>Omar's bicycle</b>
        <div style={quiet}>carries {orders[chosen]}</div>
      </div>
      <WireBeam from={`beam-order-${chosen}`} to="beam-bicycle" both signal="live" />
    </div>
  )
}

const WireBeamDemo = () => (
  <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: 72, width: '100%' }}>
    <Saturday />
    <Orders />
  </div>
)

export default {
  title: 'WireBeam',
  order: 5.7,
  wide: true,
  note: 'A wire between any two elements of the page. It finds its side, stays with them when they move, and shows the same signals as every other wire.',
  code: `<div style={{ position: 'relative' }}>
  <b ref={tides}>tides</b>
  <b ref={plan}>plan</b>
  <WireBeam from={tides} to={plan} signal="live" />
</div>`,
  Demo: WireBeamDemo,
} satisfies Demo
