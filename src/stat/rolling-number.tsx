import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from 'react'
import { useLocale } from '../look/locale'
import './stat.css'

export interface RollingNumberProps extends Omit<ComponentPropsWithoutRef<'span'>, 'children'> {
  value: number
  /** How the number is written, as in `Intl.NumberFormat`. */
  format?: Intl.NumberFormatOptions | undefined
  locale?: string | undefined
}

/** Digits roll to a new value one place at a time. It is read as one whole number. */
export function RollingNumber({ value, format, locale, className, ...rest }: RollingNumberProps) {
  const formatter = new Intl.NumberFormat(useLocale(locale), format)
  const text = formatter.format(value)
  const { numberingSystem } = formatter.resolvedOptions()
  const plain = new Intl.NumberFormat(`en-u-nu-${numberingSystem}`)
  const digits = Array.from({ length: 10 }, (_, n) => plain.format(n))

  // Keys count places from the right, so units stay units when the length changes. Text between
  // digits stays in one piece, because some scripts cannot be split into characters.
  const parts: ReactNode[] = []
  let places = 0
  let between = ''
  const flush = () => {
    if (between) parts.unshift(<span key={`text ${places}`}>{between}</span>)
    between = ''
  }
  for (const char of [...text].reverse()) {
    const digit = digits.indexOf(char)
    if (digit < 0) {
      between = char + between
      continue
    }
    flush()
    places += 1
    parts.unshift(
      <span key={`digit ${places}`} className="dw-roll-place">
        <span className="dw-roll-strip" style={{ '--dw-digit': digit } as CSSProperties}>
          {digits.map((each) => (
            <span key={each}>{each}</span>
          ))}
        </span>
      </span>,
    )
  }
  flush()

  return (
    <span {...rest} className={className ? `dw-roll ${className}` : 'dw-roll'}>
      <span className="dw-hidden">{text}</span>
      <span className="dw-roll-shown" aria-hidden="true">
        {parts}
      </span>
    </span>
  )
}
