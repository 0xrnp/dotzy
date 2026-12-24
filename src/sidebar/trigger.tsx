import { Dialog as Base } from '@base-ui/react/dialog'
import type { ComponentProps, ReactNode } from 'react'
import { Icon } from '../look/icon'
import { type SidebarHandle, useNarrow } from './handle'
import './sidebar.css'

export interface SidebarTriggerProps
  extends Omit<ComponentProps<typeof Base.Trigger>, 'className' | 'handle' | 'children'> {
  handle: SidebarHandle
  label?: string | undefined
  className?: string | undefined
  children?: ReactNode
}

/** Opens the drawer. It is only there while the sidebar is a drawer. */
export function SidebarTrigger({
  handle,
  label = 'Open menu',
  className,
  children = <Icon name="menu" />,
  ...rest
}: SidebarTriggerProps) {
  if (!useNarrow(handle.query)) return null
  return (
    <Base.Trigger
      aria-label={label}
      {...rest}
      handle={handle.dialog}
      className={className ? `ww-sidebar-button ${className}` : 'ww-sidebar-button'}
    >
      {children}
    </Base.Trigger>
  )
}
