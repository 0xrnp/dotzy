import {
  type ComponentPropsWithoutRef,
  type MouseEvent,
  type ReactNode,
  useRef,
  useState,
} from 'react'
import { plainLink, type RenderLink } from '../link/link'
import { Icon } from '../look/icon'
import { Wire } from '../wire'
import './link-card.css'

export interface LinkCardProps
  extends Omit<ComponentPropsWithoutRef<'div'>, 'children' | 'className' | 'title'> {
  className?: string | undefined
  /** Where it goes. */
  href: string
  title: string
  description?: ReactNode
  /** Whose page it is, such as its address without the rest. */
  site?: ReactNode
  /** Leave `alt` out when it only decorates. */
  picture?: { src: string; alt?: string; width?: number; height?: number } | undefined
  renderLink?: RenderLink | undefined
}

const WIRE = { strands: 1, taper: false, glow: 5 } as const

/** Presses the one link in the card, unless someone was selecting text. */
function pressLink(event: MouseEvent<HTMLElement>) {
  const card = event.currentTarget
  const { target } = event
  // The right button is for the menu of the browser.
  if (event.button > 1 || (target instanceof Element && target.closest('a'))) return
  const selection = getSelection()
  if (selection && !selection.isCollapsed && card.contains(selection.anchorNode)) return
  // The middle button opens a new tab, as a link does.
  const newTab = event.button === 1
  card.querySelector('a')?.dispatchEvent(
    new window.MouseEvent('click', {
      bubbles: true,
      cancelable: true,
      view: window,
      ctrlKey: event.ctrlKey || newTab,
      metaKey: event.metaKey || newTab,
      shiftKey: event.shiftKey,
      altKey: event.altKey,
    }),
  )
}

/** A preview of another page. Everything in it is given, and nothing is fetched. */
export function LinkCard({
  className,
  href,
  title,
  description,
  site,
  picture,
  renderLink = plainLink,
  onClick,
  onAuxClick,
  ...rest
}: LinkCardProps) {
  const [near, setNear] = useState(false)
  /** While the card presses its link. That press comes back here, and it is not another one. */
  const pressing = useRef(false)
  // For a hand only. The link itself answers the keyboard.
  const pressedBy =
    (tell: ((event: MouseEvent<HTMLDivElement>) => void) | undefined) =>
    (event: MouseEvent<HTMLDivElement>) => {
      if (pressing.current) return
      tell?.(event)
      if (event.defaultPrevented) return
      pressing.current = true
      pressLink(event)
      pressing.current = false
    }
  const press = { onClick: pressedBy(onClick), onAuxClick: pressedBy(onAuxClick) }
  return (
    <div
      onPointerEnter={() => setNear(true)}
      onPointerLeave={() => setNear(false)}
      {...rest}
      {...press}
      className={className ? `dz-link-card ${className}` : 'dz-link-card'}
    >
      <div className="dz-link-card-text">
        {renderLink({
          href,
          className: 'dz-link-card-title',
          onFocus: () => setNear(true),
          onBlur: () => setNear(false),
          children: title,
        })}
        {description ? <div className="dz-link-card-description">{description}</div> : null}
        <div className="dz-link-card-way">
          {site ? <span>{site}</span> : null}
          <Wire signal={near ? 'lit' : 'idle'} options={WIRE} />
          <Icon name="arrow-right" />
        </div>
      </div>
      {picture ? (
        <img {...picture} alt={picture.alt ?? ''} loading="lazy" decoding="async" />
      ) : null}
    </div>
  )
}
