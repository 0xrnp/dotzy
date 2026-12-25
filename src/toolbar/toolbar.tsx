import { Toggle } from '@base-ui/react/toggle'
import { Toolbar as Base } from '@base-ui/react/toolbar'
import { type ComponentProps, useState } from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Wire } from '../wire'
import './toolbar.css'

export interface ToolbarProps extends Omit<ComponentProps<typeof Base.Root>, 'className'> {
  className?: string | undefined
  /** Names the toolbar. */
  label: string
}

export function Toolbar({ label, className, ...rest }: ToolbarProps) {
  return (
    <Base.Root
      {...rest}
      aria-label={label}
      className={className ? `dw-toolbar ${className}` : 'dw-toolbar'}
    />
  )
}

export interface ToolbarGroupProps extends Omit<ComponentProps<typeof Base.Group>, 'className'> {
  className?: string | undefined
  label?: string | undefined
}

/** Items that belong together. A line separates one group from the next. */
export function ToolbarGroup({ label, className, ...rest }: ToolbarGroupProps) {
  return (
    <Base.Group
      {...rest}
      aria-label={label}
      className={className ? `dw-toolbar-group ${className}` : 'dw-toolbar-group'}
    />
  )
}

export interface ToolbarButtonProps extends Omit<ComponentProps<typeof Base.Button>, 'className'> {
  className?: string | undefined
}

export function ToolbarButton({ className, ...rest }: ToolbarButtonProps) {
  return (
    <Base.Button
      {...rest}
      className={className ? `dw-toolbar-item ${className}` : 'dw-toolbar-item'}
    />
  )
}

type ToggleProps = ComponentProps<typeof Toggle>

export interface ToolbarToggleProps extends Omit<ToolbarButtonProps, 'value' | 'defaultValue'> {
  /** On or off, when the page keeps it. */
  pressed?: boolean | undefined
  defaultPressed?: boolean | undefined
  onPressedChange?: ToggleProps['onPressedChange'] | undefined
}

const WIRE = { taper: false, swell: 0.4, glow: 0 } as const

export function ToolbarToggle({
  pressed,
  defaultPressed = false,
  onPressedChange,
  disabled = false,
  className,
  children,
  ...rest
}: ToolbarToggleProps) {
  const [kept, setKept] = useState(defaultPressed)
  const on = pressed ?? kept
  return (
    <ToolbarButton
      {...rest}
      disabled={disabled}
      className={className}
      render={
        <Toggle
          pressed={on}
          onPressedChange={(next, details) => {
            onPressedChange?.(next, details)
            if (!details.isCanceled) setKept(next)
          }}
        />
      }
    >
      {children}
      <Wire className="dw-toolbar-wire" signal={on ? 'lit' : 'idle'} options={WIRE} />
    </ToolbarButton>
  )
}

export interface ToolbarLinkProps
  extends Omit<ComponentProps<typeof Base.Link>, 'className' | 'href' | 'render'> {
  className?: string | undefined
  /** Where it goes. */
  href: string
  /** This link leads to the page being shown. */
  current?: boolean | undefined
  renderLink?: RenderLink | undefined
}

export function ToolbarLink({
  href,
  current = false,
  renderLink = plainLink,
  className,
  children,
  ...rest
}: ToolbarLinkProps) {
  return (
    <Base.Link
      {...rest}
      href={href}
      aria-current={current ? 'page' : undefined}
      className={className ? `dw-toolbar-item ${className}` : 'dw-toolbar-item'}
      render={(props) => renderLink({ ...props, href })}
    >
      {children}
      {current ? <Wire className="dw-toolbar-wire" signal="lit" options={WIRE} /> : null}
    </Base.Link>
  )
}
