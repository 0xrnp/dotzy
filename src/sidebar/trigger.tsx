import { Dialog as Base } from '@base-ui/react/dialog'
import type { ComponentProps, ReactNode } from 'react'
import { Icon } from '../look/icon'
import { type SidebarHandle, useNarrow } from './handle'
import './sidebar.css'

export interface SidebarTriggerProps
  extends Omit<ComponentProps<typeof Base.Trigger>, 'className' | 'handle' | 'children'> {
  /** The one given to the Sidebar, from `createSidebarHandle()`. */
  handle: SidebarHandle
  label?: string | undefined
  className?: string | undefined
  children?: ReactNode
}

/** Opens the drawer. It is only there while the sidebar is a drawer. */
export function SidebarTrigger({
  handle,
  label,
  className,
  children,
  ...rest
}: SidebarTriggerProps) {
  if (!useNarrow(handle.query)) return null
  return (
    <Base.Trigger
      // What can be read is the name already.
      aria-label={label ?? (children ? undefined : 'Open menu')}
      {...rest}
      handle={handle.dialog}
      className={className ? `dz-sidebar-button ${className}` : 'dz-sidebar-button'}
    >
      {children ?? <Icon name="menu" />}
    </Base.Trigger>
  )
}
