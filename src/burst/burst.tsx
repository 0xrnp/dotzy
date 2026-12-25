import {
  type ComponentPropsWithoutRef,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
} from 'react'
import type { Tone } from '../engine/wire'
import { useDotzy } from '../look/provider'
import { launch } from './launch'
import './burst.css'

export interface BurstOptions {
  /** One of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/**
 * A ring of dots that leaves an element, for the moment something succeeded. Put the ref on the
 * element and call the function. Say the success in words as well: this is for the eye only, and
 * nothing is shown with reduced motion.
 */
export function useBurst<E extends HTMLElement = HTMLElement>({
  color = 'done',
}: BurstOptions = {}): readonly [ref: RefObject<E | null>, burst: () => void] {
  const ref = useRef<E>(null)
  const { motion, portal } = useDotzy()
  const burst = useCallback(() => {
    const home = portal === undefined ? document.body : portal
    if (motion !== 'off' && ref.current && home) launch(ref.current, home, color)
  }, [motion, portal, color])
  return [ref, burst]
}

export interface BurstProps extends Omit<ComponentPropsWithoutRef<'span'>, 'color'>, BurstOptions {
  /** A ring leaves when this becomes true, but not when it is true from the start. */
  when: boolean
}

/**
 * Sends out a ring of dots around its children when something succeeded. For a big moment there is
 * `useFireworks`, which plays over the whole page.
 */
export function Burst({ when, color, className, children, ...rest }: BurstProps) {
  const [ref, burst] = useBurst<HTMLSpanElement>({ color })
  const before = useRef(when)
  useEffect(() => {
    if (when && !before.current) burst()
    before.current = when
  }, [when, burst])
  return (
    <span {...rest} ref={ref} className={className ? `dz-burst ${className}` : 'dz-burst'}>
      {children}
    </span>
  )
}
