import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { useLive } from '../article/use-live'
import { useWidth } from '../chart/use-plot'
import type { Signal } from '../engine/signal'
import { WireText } from '../wire-text'
import { fitName } from './fit-name'
import './hero.css'

export interface HeroProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'role'> {
  className?: string | undefined
  /** Drawn with wires, as large as fits. A line break in it is kept. */
  name: string
  /** What you do, in a few words. Not called `role`, which is an ARIA attribute. */
  tagline?: ReactNode
  intro?: ReactNode
  /** Buttons or links. */
  actions?: ReactNode
  /** Something that works: a WireGraph, a Chart, a Terminal. */
  live?: ReactNode
  /** `beside` goes under the text by itself when there is no room. */
  livePosition?: 'beside' | 'under' | undefined
  /** What the wires of the name show. Say the same in text, for example in `live`. */
  signal?: Signal | undefined
  headingLevel?: 1 | 2 | 3 | undefined
}

export function Hero({
  className,
  name,
  tagline,
  intro,
  actions,
  live,
  livePosition = 'beside',
  signal,
  headingLevel = 1,
  ...rest
}: HeroProps) {
  const scripted = useLive()
  const [box, width] = useWidth<HTMLDivElement>()
  const Heading = `h${headingLevel}` as const
  const lengths = name.split('\n').map((line) => line.length)
  const words = name.split(/\s+/).map((word) => word.length)
  const size = {
    '--ww-hero-line': Math.max(1, ...lengths),
    '--ww-hero-word': Math.max(1, ...words),
  } as CSSProperties
  return (
    <div {...rest} className={className ? `ww-hero ${className}` : 'ww-hero'}>
      <div ref={box} className="ww-hero-name" style={size}>
        {/* Without scripts there are no wires, and the name is what must not be missing. */}
        {scripted ? (
          <WireText as={Heading} signal={signal}>
            {fitName(name, width)}
          </WireText>
        ) : (
          <Heading className="ww-hero-plain">{name}</Heading>
        )}
      </div>
      <div className="ww-hero-rest" data-live={live ? livePosition : undefined}>
        <div className="ww-hero-text">
          {tagline ? <p className="ww-hero-tagline">{tagline}</p> : null}
          {intro ? <div className="ww-hero-intro">{intro}</div> : null}
          {actions ? <div className="ww-hero-actions">{actions}</div> : null}
        </div>
        {live ? <div className="ww-hero-live">{live}</div> : null}
      </div>
    </div>
  )
}
