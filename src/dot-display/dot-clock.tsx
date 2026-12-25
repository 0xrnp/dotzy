import { type ComponentPropsWithoutRef, useMemo } from 'react'
import type { Tone } from '../engine/wire'
import { useLocale } from '../look/locale'
import { widthOf } from './display'
import { Panel } from './panel'
import { useNow, useZone } from './time'

export interface DotClockProps
  extends Omit<ComponentPropsWithoutRef<'time'>, 'children' | 'dateTime'> {
  /** For example `Asia/Kolkata`. The visitor's own when left out, or when there is none like it. */
  timeZone?: string | undefined
  /** Shows the seconds too. */
  seconds?: boolean | undefined
  /** With `AM` and `PM`. Left out, as the page's `locale` or the visitor writes the time. */
  hour12?: boolean | undefined
  /** Pixels from one dot to the next, or fewer when there is no room. A digit is 7 dots high. */
  size?: number | undefined
  /** The colour of a lit dot: one of the theme, such as `good`, or any CSS colour. */
  color?: Tone | undefined
}

/** A digit's width of nothing, so that the clock does not jump at ten. */
const BLANK = '\u2007'

/** The time on a display of dots. A server does not know it, so there the display is empty. */
export function DotClock({
  timeZone,
  seconds = false,
  hour12,
  size = 6,
  color = 'accent',
  className,
  ...rest
}: DotClockProps) {
  const now = useNow(seconds)
  const locale = useLocale()
  const zone = useZone('DotClock', timeZone)
  const { halves, said, minute, shown } = useMemo(() => {
    const options = { timeZone: zone, minute: '2-digit' } as const
    const said = new Intl.DateTimeFormat(locale, { ...options, hour: 'numeric', hour12 })
    const halves = said.resolvedOptions().hour12 ?? false
    const plain = { ...options, hour: '2-digit', hourCycle: 'h23' } as const
    return {
      halves,
      said,
      minute: new Intl.DateTimeFormat('en-GB', plain),
      // The font of the display has the digits and letters of English only.
      shown: new Intl.DateTimeFormat('en-US', {
        ...(halves ? { ...options, hour: 'numeric', hourCycle: 'h12' } : plain),
        ...(seconds ? { second: '2-digit' } : {}),
      }),
    }
  }, [zone, seconds, hour12, locale])

  const widest = `00:00${seconds ? ':00' : ''}${halves ? ' PM' : ''}`
  const text = now === null ? '' : shown.format(now * 1000)
  return (
    <time
      {...rest}
      dateTime={now === null ? undefined : minute.format(now * 1000)}
      className={className ? `dz-dot-display ${className}` : 'dz-dot-display'}
    >
      {/* Without the seconds, which are over before they are read. */}
      <span className="dz-hidden">{now === null ? null : said.format(now * 1000)}</span>
      <Panel
        text={text.padStart(widest.length, BLANK)}
        size={size}
        color={color}
        columns={widthOf(widest)}
        shrinks
      />
    </time>
  )
}
