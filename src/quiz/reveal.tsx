import { type ComponentPropsWithoutRef, type ReactNode, useEffect, useRef, useState } from 'react'
import { Icon } from '../look/icon'
import './quiz.css'

export interface RevealProps
  extends Omit<ComponentPropsWithoutRef<'details'>, 'className' | 'children' | 'open'> {
  className?: string | undefined
  /** What to think about first. */
  prompt: ReactNode
  children?: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  showLabel?: string | undefined
  hideLabel?: string | undefined
}

/** Think first, then look. A native `details`, so it works without scripts. */
export function Reveal({
  className,
  prompt,
  children,
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  showLabel = 'Show the answer',
  hideLabel = 'Hide the answer',
  onToggle,
  ...rest
}: RevealProps) {
  const [own, setOwn] = useState(defaultOpen)
  const open = controlled ?? own
  const details = useRef<HTMLDetailsElement>(null)

  // A closed `details` prints nothing, so it is opened for the paper and closed again after.
  useEffect(() => {
    let was = false
    const before = () => {
      was = details.current?.open ?? false
      if (details.current) details.current.open = true
    }
    const after = () => {
      if (details.current) details.current.open = was
    }
    addEventListener('beforeprint', before)
    addEventListener('afterprint', after)
    return () => {
      removeEventListener('beforeprint', before)
      removeEventListener('afterprint', after)
    }
  }, [])

  return (
    <details
      {...rest}
      ref={details}
      className={className ? `dz-reveal ${className}` : 'dz-reveal'}
      open={open}
      onToggle={(event) => {
        onToggle?.(event)
        const next = event.currentTarget.open
        // Opening for print is not the reader asking to see it.
        if (next === open || matchMedia('print').matches) return
        setOwn(next)
        onOpenChange?.(next)
        // The browser has already moved. A controlled one goes back until its owner agrees.
        if (controlled !== undefined) event.currentTarget.open = controlled
      }}
    >
      <summary>
        <span className="dz-reveal-words">
          <span className="dz-reveal-prompt">{prompt}</span>
          <span className="dz-reveal-action">{open ? hideLabel : showLabel}</span>
        </span>
        <Icon name={open ? 'minus' : 'plus'} />
      </summary>
      <div className="dz-reveal-answer">{children}</div>
    </details>
  )
}
