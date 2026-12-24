import { ScrollArea as Base } from '@base-ui/react/scroll-area'
import type { ComponentProps } from 'react'
import './scroll-area.css'

export interface ScrollAreaProps
  extends Omit<ComponentProps<typeof Base.Root>, 'className' | 'aria-label'> {
  className?: string | undefined
  /** Names the region for people who reach it by keyboard. */
  label: string
}

/** Give it a height, max-height or width. It scrolls what does not fit. */
export function ScrollArea({ label, children, className, ...rest }: ScrollAreaProps) {
  return (
    <Base.Root {...rest} className={className ? `ww-scroll ${className}` : 'ww-scroll'}>
      <Base.Viewport className="ww-scroll-viewport" role="region" aria-label={label}>
        <Base.Content>{children}</Base.Content>
      </Base.Viewport>
      {(['vertical', 'horizontal'] as const).map((orientation) => (
        <Base.Scrollbar key={orientation} className="ww-scroll-bar" orientation={orientation}>
          <Base.Thumb className="ww-scroll-thumb" />
        </Base.Scrollbar>
      ))}
      <Base.Corner />
    </Base.Root>
  )
}
