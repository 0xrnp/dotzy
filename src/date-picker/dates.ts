/*
 * Dates here are calendar days in local time. Only local getters are used:
 * toISOString would move the day in any zone that is not UTC.
 */

export const toLocalDay = (date: Date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate())

/** YYYY-MM-DD, the form a date input submits. */
export function toIsoDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0')
  const year = String(date.getFullYear()).padStart(4, '0')
  return `${year}-${two(date.getMonth() + 1)}-${two(date.getDate())}`
}

// Regions whose week does not start on Monday, from CLDR. Days count from 0 for Sunday.
const SUNDAY = new Set(
  'AG AS BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN IS JM JP KE KH KR LA MH MM MO MT MX MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW'.split(
    ' ',
  ),
)
const SATURDAY = new Set('AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' '))

type WeekInfo = { firstDay: number }
type LocaleWithWeek = Intl.Locale & { getWeekInfo?: () => WeekInfo; weekInfo?: WeekInfo }

export function weekStart(locale: string): 0 | 1 | 2 | 3 | 4 | 5 | 6 {
  const info = new Intl.Locale(locale) as LocaleWithWeek
  const firstDay = (info.getWeekInfo?.() ?? info.weekInfo)?.firstDay
  // 1 is Monday and 7 is Sunday.
  if (firstDay !== undefined) return (firstDay % 7) as 0 | 1 | 2 | 3 | 4 | 5 | 6
  // Firefox has no week information.
  const region = info.maximize().region ?? ''
  if (region === 'MV') return 5
  if (SATURDAY.has(region)) return 6
  return SUNDAY.has(region) ? 0 : 1
}

/**
 * Names and numbers for the calendar, all from Intl, so that no locale data is
 * bundled. The grid is Gregorian, so every format asks for that calendar.
 */
export function intlFor(locale: string | undefined) {
  const format = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, { ...options, calendar: 'gregory' })
  const medium = format({ dateStyle: 'medium' })
  const full = format({ dateStyle: 'full' })
  const month = format({ month: 'long', year: 'numeric' })
  const day = format({ day: 'numeric' })
  const short = format({ weekday: 'short' })
  const narrow = format({ weekday: 'narrow' })
  const long = format({ weekday: 'long' })
  const code = medium.resolvedOptions().locale
  const text = new Intl.Locale(code) as Intl.Locale & {
    getTextInfo?: () => { direction?: string }
  }
  return {
    code,
    direction: text.getTextInfo?.().direction,
    weekStartsOn: weekStart(code),
    medium: (date: Date) => medium.format(date),
    full: (date: Date) => full.format(date),
    month: (date: Date) => month.format(date),
    // Without the suffix some locales add, such as the one in Japanese.
    day: (date: Date) =>
      day.formatToParts(date).find((part) => part.type === 'day')?.value ?? day.format(date),
    weekday: (date: Date) => {
      const name = short.format(date)
      return name.length > 4 ? narrow.format(date) : name
    },
    longWeekday: (date: Date) => long.format(date),
  }
}
