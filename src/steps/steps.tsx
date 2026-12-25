import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react'
import { cssColor } from '../engine/palette'
import type { Signal } from '../engine/signal'
import type { Tone } from '../engine/wire'
import { Wire } from '../wire'
import './steps.css'

export type StepState = 'waiting' | 'running' | 'done' | 'failed' | 'skipped'

export interface Step {
  id: string
  label: ReactNode
  state: StepState
  note?: ReactNode
}

export interface StepsProps extends Omit<ComponentPropsWithoutRef<'ol'>, 'children' | 'className'> {
  className?: string | undefined
  /** Name of the list. */
  label: string
  items: readonly Step[]
  /** `horizontal` still turns vertical when the container is too narrow for it. */
  direction?: 'horizontal' | 'vertical' | undefined
  stateLabels?: Partial<Record<StepState, string>> | undefined
  /** The colour of what runs and is done: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

const SIGNALS: Record<StepState, Signal> = {
  waiting: 'idle',
  running: 'busy',
  done: 'done',
  failed: 'failed',
  skipped: 'open',
}
const isWork = (state: StepState) => state === 'running' || state === 'done'
/** Narrowest a step can be before the list turns vertical. */
const STEP_WIDTH = 112
const WIRE = { taper: false, swell: 0.5, sag: 6, gap: 6, every: 40 } as const

function useNarrowerThan(width: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [narrow, setNarrow] = useState(false)
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const measure = () => setNarrow(box.clientWidth > 0 && box.clientWidth < width)
    const observer = new ResizeObserver(measure)
    observer.observe(box)
    measure()
    return () => observer.disconnect()
  }, [width])
  return [ref, narrow] as const
}

export function Steps({
  className,
  label,
  items,
  direction = 'horizontal',
  stateLabels,
  color,
  style,
  ...rest
}: StepsProps) {
  const [box, narrow] = useNarrowerThan(items.length * STEP_WIDTH)
  const shown = narrow ? 'vertical' : direction

  return (
    <div ref={box} className={className ? `dz-steps ${className}` : 'dz-steps'}>
      <ol
        {...rest}
        aria-label={label}
        data-direction={shown}
        style={color ? ({ '--dz-steps-color': cssColor(color), ...style } as CSSProperties) : style}
      >
        {items.map((step, i) => (
          <li
            key={step.id}
            data-state={step.state}
            aria-current={step.state === 'running' ? 'step' : undefined}
          >
            <span className="dz-steps-rail" aria-hidden="true">
              <span className="dz-steps-node" />
              {i < items.length - 1 ? (
                <span className="dz-steps-link">
                  <Wire
                    signal={SIGNALS[step.state]}
                    color={isWork(step.state) ? color : undefined}
                    options={WIRE}
                  />
                </span>
              ) : null}
            </span>
            <span className="dz-steps-text">
              <span className="dz-steps-label">{step.label}</span>
              <span className="dz-hidden">: </span>
              <span className="dz-steps-state">{stateLabels?.[step.state] ?? step.state}</span>
              {step.note ? <span className="dz-steps-note">{step.note}</span> : null}
            </span>
          </li>
        ))}
      </ol>
    </div>
  )
}
