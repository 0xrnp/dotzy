import type { ReactNode } from 'react'
import { Icon, type IconName } from '../look/icon'
import type { useSorting } from './use-sorting'
import './handle.css'

export interface HandleStep {
  label: string
  icon: IconName
  /** Rows down, and lists onward. */
  by: readonly [down: number, across: number]
}

interface HandleProps {
  name: string
  label: string
  helpId: string
  sorting: ReturnType<typeof useSorting>
  disabled: boolean
  /** Stays for now. Not `disabled`, which would drop the focus. */
  locked?: boolean | undefined
  /** For someone who can press, but not drag. Shown while the row is held without a pointer. */
  steps: readonly HandleStep[]
}

/** Six dots to take a row by. */
export function Handle({
  name,
  label,
  helpId,
  sorting,
  disabled,
  locked = false,
  steps,
}: HandleProps): ReactNode {
  const held = sorting.held?.key === name ? sorting.held : null
  return (
    <>
      <button
        type="button"
        data-sort-handle
        className="dw-grip"
        aria-label={label}
        aria-describedby={helpId}
        aria-pressed={held !== null}
        aria-disabled={locked || undefined}
        disabled={disabled}
        onKeyDown={sorting.keys}
        onBlur={(event) => sorting.left(event, name)}
        onClick={(event) => {
          // Safari does not focus a button that is clicked.
          event.currentTarget.focus()
          sorting.toggle(name)
        }}
      >
        <span className="dw-grip-dots" />
      </button>
      {held?.by === 'keys' ? (
        <span className="dw-grip-steps">
          {steps.map(({ label: step, icon, by }) => (
            <button
              key={icon}
              type="button"
              aria-label={step}
              data-sign={icon}
              onKeyDown={sorting.keys}
              onBlur={(event) => sorting.left(event, name)}
              // The handle keeps the focus, and with it the arrow keys.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => sorting.steps(...by)}
            >
              <Icon name={icon} />
            </button>
          ))}
        </span>
      ) : null}
    </>
  )
}
