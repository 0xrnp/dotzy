import {
  type ComponentPropsWithoutRef,
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocale } from '../look/locale'
import { useDotzy } from '../look/provider'
import { placesOf, withGone } from './places'
import './count-up.css'

export interface CountUpProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  /** What it counts to. When it changes, only the digits that differ roll. */
  value: number
  /** How the number is written, as in `Intl.NumberFormat`. */
  format?: Intl.NumberFormatOptions | undefined
  locale?: string | undefined
  /** Milliseconds that counting takes. With 0 it only rolls when the number changes. */
  duration?: number | undefined
}

/** So much of it has to be in view before it counts. */
const IN_VIEW = 0.5
/** More whole turns than this are only a blur. */
const MOST_TURNS = 3

/**
 * Counts to its number when it comes into view, and rolls when the number changes. It has its final
 * width from the start, and a screen reader and a server only ever know the final number.
 */
export function CountUp({
  value,
  format,
  locale,
  duration = 1400,
  className,
  style,
  onAnimationEnd,
  ...rest
}: CountUpProps) {
  const { motion } = useDotzy()
  const root = useRef<HTMLSpanElement>(null)
  // It counts by itself from the first moment. Only what is out of view is told to wait.
  const [phase, setPhase] = useState<'counting' | 'waiting' | 'done'>('counting')
  const written = useLocale(locale)
  // An object written in place is a new one each time, so its content decides.
  const options = JSON.stringify(format)
  const { text, places, digits } = useMemo(() => {
    // Nobody means the minus of a zero, or of what was rounded to one.
    const formatter = new Intl.NumberFormat(written, {
      signDisplay: 'negative',
      ...(options ? JSON.parse(options) : undefined),
    })
    const plain = new Intl.NumberFormat(`en-u-nu-${formatter.resolvedOptions().numberingSystem}`)
    return {
      text: formatter.format(value),
      places: placesOf(formatter, value),
      digits: Array.from({ length: 10 }, (_, n) => plain.format(n)).join('\n'),
    }
  }, [written, options, value])

  const [last, setLast] = useState({ value, places, shown: places, changed: false })
  let { shown, changed } = last
  if (last.places !== places) {
    changed ||= !Object.is(last.value, value)
    shown = changed ? withGone(places, last.shown) : places
    setLast({ value, places, shown, changed })
  }

  const mayCount = motion === 'lively' && duration > 0
  const counts = mayCount && phase !== 'done'
  useEffect(() => {
    if (!root.current || !mayCount) return
    const sight = new IntersectionObserver(
      (entries) => {
        const seen = entries.at(-1)?.isIntersecting ?? true
        setPhase((old) => (old === 'done' ? old : seen ? 'counting' : 'waiting'))
        if (seen) sight.disconnect()
      },
      { threshold: IN_VIEW },
    )
    sight.observe(root.current)
    return () => sight.disconnect()
  }, [mayCount])

  let before = 0
  return (
    <span
      {...rest}
      ref={root}
      className={className ? `dz-count ${className}` : 'dz-count'}
      data-phase={counts ? phase : undefined}
      data-changed={changed || undefined}
      style={{ '--dz-count-time': `${duration}ms`, ...style } as CSSProperties}
      // All digits arrive together, so the first one speaks for the others.
      onAnimationEnd={(event) => {
        onAnimationEnd?.(event)
        setPhase('done')
      }}
    >
      <span className="dz-hidden">{text}</span>
      <span className="dz-count-shown" aria-hidden="true">
        {shown.map(({ key, text: sign, digit, rank = 0, gone }) => {
          const turns = counts && digit !== undefined ? Math.min(MOST_TURNS, before++) : 0
          return (
            <span key={key} className="dz-count-place" data-gone={gone || undefined}>
              {digit === undefined ? (
                <span className="dz-count-sign" data-sign={sign} />
              ) : (
                <span
                  className="dz-count-strip"
                  data-digits={Array(turns + 1)
                    .fill(digits)
                    .join('\n')}
                  style={
                    {
                      '--dz-count-digit': digit,
                      '--dz-count-turns': turns,
                      '--dz-count-rank': Math.min(6, rank),
                    } as CSSProperties
                  }
                />
              )}
            </span>
          )
        })}
      </span>
    </span>
  )
}
