import { Popover as Base } from '@base-ui/react/popover'
import { type ComponentPropsWithoutRef, type ReactNode, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { useDotzy } from '../look/provider'
import { useLive } from '../look/use-live'
import './definition.css'

export interface DefinitionProps extends ComponentPropsWithoutRef<'span'> {
  /** The term, as it reads in the sentence. */
  children: ReactNode
  /** A sentence or two. Text, not links: it opens without taking the focus. */
  meaning: ReactNode
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
}

export function Definition({
  children,
  meaning,
  open: controlled,
  defaultOpen = false,
  onOpenChange,
  className,
  id: given,
  onFocus,
  onKeyDown,
  onBlur,
  ...rest
}: DefinitionProps) {
  const live = useLive()
  const { portal } = useDotzy()
  const [own, setOwn] = useState(defaultOpen)
  const open = controlled ?? own
  const id = useId()
  const term = given ?? `${id}term`
  // Opened by focus, a press right after must not close it again. Enter and tap both send one.
  const byFocus = useRef(false)

  const set = (next: boolean) => {
    setOwn(next)
    onOpenChange?.(next)
  }

  return (
    <>
      {live ? (
        <Base.Root
          open={open}
          onOpenChange={(next, details) => {
            const keep = !next && byFocus.current && details.reason === 'trigger-press'
            byFocus.current = false
            if (!keep) set(next)
          }}
        >
          <Base.Trigger
            {...rest}
            id={term}
            className={className ? `dz-term ${className}` : 'dz-term'}
            openOnHover
            delay={250}
            closeDelay={150}
            aria-describedby={id}
            onFocus={(event) => {
              onFocus?.(event)
              if (!event.currentTarget.matches(':focus-visible') || open) return
              byFocus.current = true
              set(true)
            }}
            onKeyDown={(event) => {
              onKeyDown?.(event)
              // Gone before the focus moves on. A popup that is still open would catch it and drop it.
              if (event.key === 'Tab') flushSync(() => set(false))
            }}
            onBlur={(event) => {
              onBlur?.(event)
              byFocus.current = false
              set(false)
            }}
          >
            {children}
          </Base.Trigger>
          <Base.Portal container={portal}>
            <Base.Positioner className="dz-term-positioner" sideOffset={6} collisionPadding={8}>
              <Base.Popup
                className="dz-term-popup"
                // The popup is a dialog, and takes its name from the term.
                aria-labelledby={term}
                initialFocus={false}
                finalFocus={false}
              >
                {meaning}
              </Base.Popup>
            </Base.Positioner>
          </Base.Portal>
        </Base.Root>
      ) : (
        <span {...rest} id={given} className={className ? `dz-term ${className}` : 'dz-term'}>
          {children}
        </span>
      )}
      {/* Describes the button. On paper and without scripts it is read after the term. */}
      <span id={id} className="dz-term-inline" data-live={live || undefined}>
        {' '}
        ({meaning})
      </span>
    </>
  )
}
