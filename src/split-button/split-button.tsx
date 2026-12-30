import { type ComponentPropsWithoutRef, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button, type ButtonProps, type ButtonTask } from '../button'
import { Icon } from '../look/icon'
import { Menu, type MenuItem } from '../menu'
import './split-button.css'

export interface SplitButtonAction {
  /** Unique, and what a page can keep. */
  value: string
  /** What it says on the button and in the menu. */
  label: string
  /** Work to do. Both parts wait until it settles, and the button shows how it goes. */
  run?: ((task: ButtonTask) => Promise<unknown>) | undefined
  /** For what takes no time. Called when there is no `run`. */
  onSelect?: (() => void) | undefined
  busyLabel?: string | undefined
  doneLabel?: string | undefined
  failedLabel?: string | undefined
  disabled?: boolean | undefined
  /** In the menu, for actions that destroy something. */
  danger?: boolean | undefined
  /** Shown beside the label in the menu. The menu does not bind the key. */
  shortcut?: string | undefined
}

export interface SplitButtonProps
  extends Omit<ComponentPropsWithoutRef<'fieldset'>, 'children' | 'defaultValue' | 'onChange'> {
  /** Names both parts together, such as "Merge the changes". For screen readers. */
  label: string
  /** The ways to do it. The first is on the button, and the others are in the menu. */
  actions: readonly SplitButtonAction[]
  /** More for the menu, under the other ways, such as settings. */
  items?: readonly MenuItem[] | undefined
  /**
   * What a choice from the menu does: `run` does it at once, and `keep` puts it on the button, to
   * be pressed there. For both, keep `value` in the page.
   */
  pick?: 'run' | 'keep' | undefined
  /** Which action is on the button, by its `value`, when the page keeps it. */
  value?: string | undefined
  /** Which action is on the button at first. */
  defaultValue?: string | undefined
  /** Called with the `value` of what was chosen from the menu. */
  onValueChange?: ((value: string) => void) | undefined
  /** `solid` for the one thing to do here, `quiet` for the rest. */
  variant?: ButtonProps['variant']
  /** `small` is for tight places. */
  size?: ButtonProps['size']
  disabled?: boolean | undefined
  /** Names the part that opens the menu, together with `label`. */
  moreLabel?: string | undefined
  /** Called when `run` rejects. Without it the error goes to the global error handler. */
  onRunError?: ((error: unknown, value: string) => void) | undefined
}

const wordsOf = ({
  label,
  busyLabel = label,
  doneLabel = 'Done',
  failedLabel = 'Failed, try again',
}: SplitButtonAction) => ({ busyLabel, doneLabel, failedLabel })

/** One thing to do, and a menu with other ways to do it. */
export function SplitButton({
  label,
  actions,
  items = [],
  pick = 'run',
  value,
  defaultValue,
  onValueChange,
  variant,
  size,
  disabled = false,
  moreLabel = 'Other ways',
  onRunError,
  className,
  ...rest
}: SplitButtonProps) {
  const [held, setHeld] = useState(defaultValue)
  /** What the next press does instead: chosen from the menu, or failed and to be tried again. */
  const [asked, setAsked] = useState<string>()
  /** The last one that ran. Its words say how it went, also when another is on the button. */
  const [ran, setRan] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  /** A new action on the button does not begin with the failure of the last one. */
  const [turn, setTurn] = useState(0)
  const button = useRef<HTMLButtonElement>(null)
  const picked = useRef(false)

  const find = (wanted: string | undefined) => actions.find((one) => one.value === wanted)
  const main = find(value ?? held) ?? actions[0]
  if (!main) return null
  const next = find(asked) ?? main

  const work = async (task: ButtonTask) => {
    setRan(next.value)
    setBusy(true)
    try {
      await next.run?.(task)
      setAsked(undefined)
    } catch (error) {
      setAsked(next.value)
      throw error
    } finally {
      setBusy(false)
    }
  }

  const choose = (action: SplitButtonAction) => {
    picked.current = true
    if (action.value !== main.value) onValueChange?.(action.value)
    if (pick === 'keep') {
      setHeld(action.value)
      setAsked(undefined)
      setTurn(turn + 1)
    } else if (action.run) {
      // The button has to know what to do before it is pressed, and may be disabled until then.
      flushSync(() => setAsked(action.value))
      button.current?.click()
    } else action.onSelect?.()
  }

  const others = actions
    .filter((one) => one !== next)
    .map(
      (one): MenuItem => ({
        label: one.label,
        disabled: one.disabled,
        danger: one.danger,
        shortcut: one.shortcut,
        onSelect: () => choose(one),
      }),
    )
  const more: MenuItem[] =
    others.length > 0 && items.length > 0
      ? [...others, { separator: true }, ...items]
      : [...others, ...items]
  const room = actions.flatMap((one) => [
    one.label,
    ...(one.run ? Object.values(wordsOf(one)) : []),
  ])
  const look = { variant, size }

  return (
    <fieldset
      {...rest}
      aria-label={label}
      className={className ? `dz-split-button ${className}` : 'dz-split-button'}
      data-variant={variant}
      data-size={size}
      data-busy={busy || undefined}
      data-alone={more.length === 0 || undefined}
    >
      <Button
        {...look}
        {...wordsOf(find(ran) ?? main)}
        key={turn}
        ref={button}
        className="dz-split-button-main"
        disabled={disabled || (next.disabled ?? false)}
        run={actions.some(({ run }) => run) ? work : undefined}
        onRunError={onRunError && ((error) => onRunError(error, next.value))}
        onClick={(event) => {
          if (next.run) return
          event.preventDefault()
          next.onSelect?.()
        }}
      >
        <span>{main.label}</span>
        {/* The button is as wide as the longest of all, so that it never jumps. */}
        <span className="dz-split-button-room" aria-hidden="true">
          {[...new Set(room)].map((words) => (
            <span key={words}>{words}</span>
          ))}
        </span>
      </Button>
      {more.length > 0 ? (
        <Menu
          items={more}
          align="end"
          open={open && !busy}
          onOpenChange={(wanted) => {
            if (wanted) picked.current = false
            setOpen(wanted && !busy)
          }}
          // Not to a button that is disabled, or the focus would be lost.
          finalFocus={() => (picked.current && !button.current?.disabled ? button.current : true)}
          trigger={
            <Button
              {...look}
              className="dz-split-button-more"
              aria-label={`${moreLabel}, ${label}`}
              disabled={disabled || busy}
              focusableWhenDisabled={busy}
            >
              <Icon name="down" />
            </Button>
          }
        />
      ) : null}
    </fieldset>
  )
}
