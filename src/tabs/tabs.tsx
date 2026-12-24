import { Tabs as BaseTabs } from '@base-ui/react/tabs'
import { type ComponentProps, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Wire } from '../wire'
import './tabs.css'

export interface TabItem {
  value: string
  label: ReactNode
  content: ReactNode
  disabled?: boolean | undefined
}

type RootProps = ComponentProps<typeof BaseTabs.Root>

export interface TabsProps
  extends Omit<
    RootProps,
    'className' | 'children' | 'value' | 'defaultValue' | 'onValueChange' | 'orientation'
  > {
  className?: string | undefined
  /** Names the row of tabs for assistive technology. */
  label: string
  items: readonly TabItem[]
  value?: string | undefined
  defaultValue?: string | undefined
  onValueChange?: ((value: string, details: BaseTabs.Root.ChangeEventDetails) => void) | undefined
}

/** Keeps the chosen tab clear of the faded edge, and shows that there is another one. */
const PEEK = 40

export function Tabs({
  label,
  items,
  value,
  defaultValue,
  onValueChange,
  className,
  ...rest
}: TabsProps) {
  const [picked, setPicked] = useState(defaultValue)
  const kept = items.some((item) => item.value === picked)
  const current = value ?? (kept ? picked : items.find((item) => !item.disabled)?.value) ?? null
  const list = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const row = list.current
    const tab = row?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
    if (!row || !tab || current === null) return
    // Scrolls the row only. scrollIntoView would move the page as well.
    const start = tab.offsetLeft - PEEK
    const end = tab.offsetLeft + tab.offsetWidth + PEEK
    if (start < row.scrollLeft) row.scrollLeft = start
    else if (end > row.scrollLeft + row.clientWidth) row.scrollLeft = end - row.clientWidth
  }, [current])

  return (
    <BaseTabs.Root
      {...rest}
      className={className ? `ww-tabs ${className}` : 'ww-tabs'}
      value={current}
      onValueChange={(next: string, details) => {
        onValueChange?.(next, details)
        if (!details.isCanceled) setPicked(next)
      }}
    >
      <BaseTabs.List ref={list} className="ww-tabs-list" aria-label={label}>
        {items.map((item) => (
          <BaseTabs.Tab
            key={item.value}
            className="ww-tabs-tab"
            value={item.value}
            disabled={item.disabled ?? false}
          >
            {item.label}
          </BaseTabs.Tab>
        ))}
        <BaseTabs.Indicator className="ww-tabs-indicator">
          <Wire className="ww-tabs-wire" signal="done" />
        </BaseTabs.Indicator>
      </BaseTabs.List>
      {items.map((item) => (
        <BaseTabs.Panel key={item.value} className="ww-tabs-panel" value={item.value}>
          {item.content}
        </BaseTabs.Panel>
      ))}
    </BaseTabs.Root>
  )
}
