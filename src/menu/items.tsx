import { Menu as Base } from '@base-ui/react/menu'
import type { ReactNode } from 'react'
import { Dots, Mark } from '../look/dots'
import { Icon } from '../look/icon'
import type { MenuEntry } from './menu'

const hasMark = (item: MenuEntry) => 'onCheckedChange' in item || 'options' in item

/** The rows of a menu. ContextMenu draws them too, because Base UI gives both the same parts. */
export function menuItems(
  entries: readonly MenuEntry[],
  emptyText: ReactNode,
  portal: HTMLElement | null | undefined,
): ReactNode {
  let separators = 0
  // With one mark in the menu every label makes room for it, so that they stay in line.
  const row = { className: 'dz-menu-item', 'data-indent': entries.some(hasMark) || undefined }
  const shortcut = (keys: string | undefined) =>
    keys ? <kbd className="dz-menu-aside">{keys}</kbd> : null
  const empty = (
    <Base.Item {...row} disabled>
      {emptyText}
    </Base.Item>
  )
  if (entries.length === 0) return empty
  return entries.map((item) => {
    if (item.separator) {
      separators += 1
      return <Base.Separator key={`separator ${separators}`} className="dz-menu-separator" />
    }
    if (item.items) {
      return (
        <Base.SubmenuRoot key={item.label} disabled={item.disabled ?? false}>
          <Base.SubmenuTrigger {...row} label={item.label}>
            <span>{item.label}</span>
            <span className="dz-menu-aside" aria-hidden="true">
              <Icon name="right" />
            </span>
          </Base.SubmenuTrigger>
          <Base.Portal container={portal}>
            <Base.Positioner className="dz-menu-positioner" sideOffset={2} collisionPadding={8}>
              <Base.Popup className="dz-menu">
                {menuItems(item.items, emptyText, portal)}
              </Base.Popup>
            </Base.Positioner>
          </Base.Portal>
        </Base.SubmenuRoot>
      )
    }
    if ('onCheckedChange' in item) {
      return (
        <Base.CheckboxItem
          key={item.label}
          {...row}
          label={item.label}
          disabled={item.disabled ?? false}
          checked={item.checked}
          onCheckedChange={(next) => item.onCheckedChange(next)}
        >
          <span className="dz-menu-mark">
            <span className="dz-pick" data-checked={item.checked || undefined}>
              <Dots />
            </span>
          </span>
          <span>{item.label}</span>
          {shortcut(item.shortcut)}
        </Base.CheckboxItem>
      )
    }
    if ('options' in item) {
      return (
        <Base.RadioGroup<string | null>
          key={item.label}
          value={item.value}
          disabled={item.disabled ?? false}
          onValueChange={(next) => {
            if (next !== null && next !== item.value) item.onValueChange(next)
          }}
        >
          <Base.GroupLabel className="dz-menu-label">{item.label}</Base.GroupLabel>
          {item.options.length === 0 ? empty : null}
          {item.options.map((option) => (
            <Base.RadioItem
              key={option.value}
              {...row}
              value={option.value}
              label={option.label}
              disabled={option.disabled ?? false}
            >
              <span className="dz-menu-mark">
                <Mark chosen={option.value === item.value} />
              </span>
              <span>{option.label}</span>
              {shortcut(option.shortcut)}
            </Base.RadioItem>
          ))}
        </Base.RadioGroup>
      )
    }
    return (
      <Base.Item
        key={item.label}
        {...row}
        label={item.label}
        disabled={item.disabled ?? false}
        data-danger={item.danger || undefined}
        onClick={item.onSelect}
      >
        <span>{item.label}</span>
        {shortcut(item.shortcut)}
      </Base.Item>
    )
  })
}
