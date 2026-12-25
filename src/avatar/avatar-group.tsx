import type { ComponentPropsWithoutRef } from 'react'
import type { Signal } from '../engine/signal'
import { Avatar, type AvatarProps } from './avatar'

export interface AvatarPerson {
  /** Needed only when two people share a name. */
  id?: string | undefined
  name: string
  src?: string | undefined
  signal?: Signal | undefined
}

export interface AvatarGroupProps extends Omit<ComponentPropsWithoutRef<'ul'>, 'children'> {
  /** Who is in it. */
  people: readonly AvatarPerson[]
  /** How many faces to show before counting the rest. */
  max?: number | undefined
  /** Width and height of each in pixels. */
  size?: number | undefined
  signalLabels?: AvatarProps['signalLabels']
  /** Names the count of people not shown. */
  moreLabel?: ((hidden: AvatarPerson[]) => string) | undefined
}

export function AvatarGroup({
  people,
  max = 4,
  size = 40,
  signalLabels,
  moreLabel = (hidden) => `${hidden.length} more: ${hidden.map((p) => p.name).join(', ')}`,
  className,
  ...rest
}: AvatarGroupProps) {
  const shown = people.slice(0, max)
  const hidden = people.slice(shown.length)
  return (
    <ul {...rest} className={className ? `dz-avatar-group ${className}` : 'dz-avatar-group'}>
      {shown.map(({ id, ...person }) => (
        <li key={id ?? person.name}>
          <Avatar {...person} size={size} signalLabels={signalLabels} />
        </li>
      ))}
      {hidden.length > 0 ? (
        <li>
          <span
            className="dz-avatar-more"
            role="img"
            aria-label={moreLabel(hidden)}
            style={{ minWidth: size, height: size, fontSize: size * 0.34 }}
          >
            +{hidden.length}
          </span>
        </li>
      ) : null}
    </ul>
  )
}
