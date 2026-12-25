import { Avatar as Base } from '@base-ui/react/avatar'
import type { ComponentProps, CSSProperties } from 'react'
import type { Signal } from '../engine/signal'
import { Wire } from '../wire'
import { initials } from './initials'
import './avatar.css'

export interface AvatarProps
  extends Omit<ComponentProps<typeof Base.Root>, 'className' | 'children' | 'style'> {
  className?: string | undefined
  style?: CSSProperties | undefined
  /** Of the person. Gives the initials and the name for screen readers. */
  name: string
  /** The picture. Without one, or when it fails, the initials are shown. */
  src?: string | undefined
  /** Width and height in pixels. */
  size?: number | undefined
  /** Presence, such as `live` for online. */
  signal?: Signal | undefined
  /** Presence in words, added to the name. */
  signalLabels?: Partial<Record<Signal, string>> | undefined
}

const SIGNAL_LABELS: Record<Signal, string> = {
  idle: 'Idle',
  lit: 'Selected',
  live: 'Online',
  busy: 'Busy',
  done: 'Done',
  strained: 'Poor connection',
  failed: 'Connection failed',
  down: 'Unreachable',
  open: 'Offline',
}
const WIRE = { taper: false, swell: 0.4, sag: 3, gap: 3, every: 20, glow: 0 } as const

export function Avatar({
  name,
  src,
  size = 40,
  signal,
  signalLabels,
  className,
  style,
  ...rest
}: AvatarProps) {
  const presence = signal ? (signalLabels?.[signal] ?? SIGNAL_LABELS[signal]) : undefined
  return (
    <Base.Root
      role="img"
      aria-label={presence ? `${name}, ${presence}` : name}
      {...rest}
      className={className ? `dw-avatar ${className}` : 'dw-avatar'}
      style={{ width: size, fontSize: size * 0.38, ...style }}
    >
      <span className="dw-avatar-face" style={{ height: size }}>
        {src ? <Base.Image className="dw-avatar-image" src={src} alt="" /> : null}
        <Base.Fallback className="dw-avatar-initials" aria-hidden="true">
          {initials(name)}
        </Base.Fallback>
      </span>
      {signal ? <Wire className="dw-avatar-wire" signal={signal} options={WIRE} /> : null}
    </Base.Root>
  )
}
