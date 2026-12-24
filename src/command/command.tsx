import { Autocomplete } from '@base-ui/react/autocomplete'
import { Dialog } from '@base-ui/react/dialog'
import { type ComponentProps, useMemo, useRef, useState } from 'react'
import { useDotwork } from '../look/provider'
import { Wire } from '../wire'
import { useHotkey } from './hotkey'
import { type CommandGroup, type CommandItem, search } from './search'
import './command.css'

export interface CommandProps
  extends Omit<ComponentProps<typeof Dialog.Popup>, 'className' | 'children' | 'onSelect'> {
  items: readonly CommandItem[]
  open?: boolean | undefined
  defaultOpen?: boolean | undefined
  onOpenChange?: ((open: boolean) => void) | undefined
  /** Opens and closes the menu, for example "mod+k". Ignored while another dialog is open. */
  hotkey?: string | undefined
  className?: string | undefined
  /** Names the dialog and its input. */
  label?: string | undefined
  placeholder?: string | undefined
  emptyText?: string | undefined
  closeLabel?: string | undefined
  /** Read out as the matches change. */
  resultsText?: ((count: number) => string) | undefined
}

const WIRE = { taper: false, swell: 0.4, sag: 4, gap: 7, every: 70 } as const
const defaultResultsText = (count: number) => (count === 1 ? '1 result' : `${count} results`)

const otherDialogOpen = () =>
  [...document.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog[open]')].some(
    (dialog) =>
      !dialog.closest('[data-closed], [hidden], [inert]') && (dialog.checkVisibility?.() ?? true),
  )

export function Command({
  items,
  open: openProp,
  defaultOpen = false,
  onOpenChange,
  hotkey,
  className,
  label = 'Command menu',
  placeholder = 'Type a command',
  emptyText = 'No matching commands',
  closeLabel = 'Close',
  resultsText = defaultResultsText,
  ...rest
}: CommandProps) {
  const [openState, setOpenState] = useState(defaultOpen)
  const open = openProp ?? openState
  const setOpen = (next: boolean) => {
    if (openProp === undefined) setOpenState(next)
    onOpenChange?.(next)
  }

  useHotkey(hotkey, () => {
    if (!open && otherDialogOpen()) return false
    setOpen(!open)
    return true
  })

  const { portal } = useDotwork()
  const input = useRef<HTMLInputElement>(null)

  return (
    <Dialog.Root open={open} onOpenChange={(next) => setOpen(next)}>
      <Dialog.Portal container={portal}>
        <Dialog.Backdrop className="dw-command-backdrop" />
        <Dialog.Popup
          initialFocus={input}
          aria-label={label}
          {...rest}
          className={className ? `dw-command ${className}` : 'dw-command'}
        >
          <Menu
            items={items}
            input={input}
            label={label}
            placeholder={placeholder}
            emptyText={emptyText}
            resultsText={resultsText}
            onRun={(item) => {
              setOpen(false)
              void item.onSelect()
            }}
          />
          <Dialog.Close className="dw-command-close">{closeLabel}</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  )
}

interface MenuProps {
  items: readonly CommandItem[]
  input: React.Ref<HTMLInputElement>
  label: string
  placeholder: string
  emptyText: string
  resultsText: (count: number) => string
  onRun: (item: CommandItem) => void
}

/** Lives inside the popup, so the query starts empty every time the menu opens. */
function Menu({ items, input, label, placeholder, emptyText, resultsText, onRun }: MenuProps) {
  const [query, setQuery] = useState('')
  const groups = useMemo(() => search(items, query), [items, query])
  const count = groups.reduce((sum, group) => sum + group.items.length, 0)

  return (
    <Autocomplete.Root
      inline
      open
      items={groups}
      filter={null}
      value={query}
      onValueChange={(next, { reason }) => {
        if (reason !== 'item-press') setQuery(next)
      }}
      itemToStringValue={(item: CommandItem) => item.label}
      autoHighlight="always"
      keepHighlight
    >
      <Autocomplete.Input
        ref={input}
        className="dw-command-input"
        aria-label={label}
        placeholder={placeholder}
      />
      <Wire
        className="dw-command-wire"
        signal={count ? 'idle' : 'open'}
        value={count ? 1 : undefined}
        options={WIRE}
      />
      <Autocomplete.Status className="dw-hidden">
        {count ? resultsText(count) : null}
      </Autocomplete.Status>
      <Autocomplete.Empty>
        {count ? null : <div className="dw-command-empty">{emptyText}</div>}
      </Autocomplete.Empty>
      <Autocomplete.List className="dw-command-list">
        {(group: CommandGroup) => (
          <Autocomplete.Group key={group.value} items={group.items} className="dw-command-group">
            {group.value ? (
              <Autocomplete.GroupLabel className="dw-command-heading">
                {group.value}
              </Autocomplete.GroupLabel>
            ) : null}
            <Autocomplete.Collection>
              {(item: CommandItem) => (
                <Autocomplete.Item
                  key={item.id}
                  value={item}
                  disabled={item.disabled ?? false}
                  className="dw-command-item"
                  onClick={() => onRun(item)}
                >
                  <span className="dw-command-label">{item.label}</span>
                  {item.shortcut ? <kbd className="dw-command-key">{item.shortcut}</kbd> : null}
                </Autocomplete.Item>
              )}
            </Autocomplete.Collection>
          </Autocomplete.Group>
        )}
      </Autocomplete.List>
    </Autocomplete.Root>
  )
}
