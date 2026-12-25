import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { useOverflows } from '../table/table'
import './equation.css'

export interface EquationProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'className' | 'children'> {
  className?: string | undefined
  /** How it is read aloud, such as "throughput is at most b divided by t". */
  text: string
  /**
   * MathML, or the element that holds what a maths library such as KaTeX or Temml rendered. An
   * app that sets HTML there answers for it, so it must never be what a visitor typed.
   */
  children?: ReactNode
  /** `true` counts by itself. */
  number?: number | boolean | undefined
  label?: string | undefined
}

export function Equation({
  className,
  text,
  children,
  number = false,
  label = 'Equation',
  style,
  ...rest
}: EquationProps) {
  const [box, scrolls] = useOverflows<HTMLDivElement>()
  const given = typeof number === 'number' ? number : undefined
  return (
    <div
      {...rest}
      className={className ? `dz-equation ${className}` : 'dz-equation'}
      style={
        given === undefined
          ? style
          : ({ counterSet: `dz-equation ${given}`, ...style } as CSSProperties)
      }
      data-numbered={number !== false || undefined}
    >
      <div ref={box} className="dz-equation-scroll" {...(scrolls ? { tabIndex: 0 } : {})}>
        {/* One picture with one reading, so it is not spelled out symbol by symbol as well. */}
        <div role="img" aria-label={text} className="dz-equation-math">
          {children}
        </div>
      </div>
      {number === false ? null : (
        <span className="dz-equation-number" data-counted={given === undefined || undefined}>
          <span className="dz-hidden">{label} </span>
          {given === undefined ? null : `(${given})`}
        </span>
      )}
    </div>
  )
}
