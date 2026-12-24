/**
 * Whether the browser writes this field with AM and PM. It follows the settings of the computer,
 * which a page cannot ask for. But a field with AM or PM in it is much wider than one without.
 */
export function showsHalves(input: HTMLInputElement): boolean | undefined {
  const box = input.parentElement
  if (!box) return undefined
  const field = document.createElement('input')
  field.type = 'time'
  field.value = '13:00'
  field.className = input.className
  const digits = document.createElement('span')
  digits.textContent = '00:00'
  const width = (element: HTMLElement) => {
    element.style.cssText = 'position:absolute;visibility:hidden;width:auto;padding:0;border:0'
    box.append(element)
    const measured = element.getBoundingClientRect().width
    element.remove()
    return measured
  }
  const plain = width(digits)
  return plain > 0 ? width(field) / plain > 1.4 : undefined
}

export interface Clock {
  /** Every part of a time as the visitor writes it. Times are minutes since midnight. */
  hour: (at: number) => string
  half: (at: number) => string | undefined
  minute: (at: number) => string
  wholeHour: (at: number) => string
  time: (at: number) => string
}

/** `halves` is 12 hours with AM and PM. Undefined leaves it to the language. */
export function clockOf(halves: boolean | undefined, locale: string | undefined): Clock {
  const options = { hour: 'numeric', timeZone: 'UTC', hour12: halves } as const
  const hour = new Intl.DateTimeFormat(locale, options)
  const time = new Intl.DateTimeFormat(locale, { ...options, minute: '2-digit' })
  const minute = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2 })
  const part = (at: number, type: Intl.DateTimeFormatPartTypes) =>
    hour.formatToParts(at * 60_000).find((one) => one.type === type)?.value
  return {
    hour: (at) => part(at, 'hour') ?? '',
    half: (at) => part(at, 'dayPeriod'),
    minute: (at) => minute.format(at % 60),
    wholeHour: (at) => hour.format(at * 60_000),
    time: (at) => time.format(at * 60_000),
  }
}
