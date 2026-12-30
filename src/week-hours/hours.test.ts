import { describe, expect, it } from 'vitest'
import { isOpenAt, type WeekHoursValue, writeHours } from '.'

const span = (from: string, to: string) => ({ from, to })
const office = [span('09:00', '17:00')]
const WEEK: WeekHoursValue = { MO: office, TU: office, WE: office, TH: office, FR: office, SA: [] }

describe('isOpenAt', () => {
  // 1 March 2027 is a Monday.
  const at = (day: number, time: string) => new Date(`2027-03-0${day}T${time}:00Z`)
  const open = (hours: WeekHoursValue, day: number, time: string) =>
    isOpenAt(hours, at(day, time), 'UTC')

  it('is open from the start until just before the end', () => {
    expect(['08:59', '09:00', '16:59', '17:00'].map((time) => open(WEEK, 1, time))).toEqual([
      false,
      true,
      true,
      false,
    ])
    expect(open(WEEK, 6, '10:00')).toBe(false)
    expect(open(WEEK, 7, '10:00')).toBe(false)
  })

  it('goes over midnight, also from Sunday to Monday', () => {
    const late = { FR: [span('22:00', '02:00')], SU: [span('22:00', '02:00')] }
    expect(open(late, 5, '01:00')).toBe(false)
    expect(open(late, 5, '23:00')).toBe(true)
    expect(open(late, 6, '01:59')).toBe(true)
    expect(open(late, 6, '02:00')).toBe(false)
    expect(open(late, 1, '01:59')).toBe(true)
    expect(open(late, 1, '02:00')).toBe(false)
  })

  it('has whole days, and evenings that end at midnight', () => {
    for (const end of ['00:00', '24:00']) {
      const hours = { MO: [span('00:00', end)], WE: [span('18:00', end)] }
      expect(open(hours, 1, '00:00')).toBe(true)
      expect(open(hours, 1, '23:59')).toBe(true)
      expect(open(hours, 2, '00:00')).toBe(false)
      expect(open(hours, 3, '23:59')).toBe(true)
      expect(open(hours, 4, '00:00')).toBe(false)
    }
  })

  it('reads the clock where the shop is, with its summer time', () => {
    // 03:45 in London is 09:15 in Kolkata.
    expect(isOpenAt(WEEK, at(1, '03:45'), 'Asia/Kolkata')).toBe(true)
    expect(isOpenAt(WEEK, at(1, '03:45'), 'Europe/London')).toBe(false)
    expect(isOpenAt(WEEK, new Date('2027-07-05T07:30:00Z'), 'Europe/Berlin')).toBe(true)
    expect(isOpenAt(WEEK, new Date('2027-01-04T07:30:00Z'), 'Europe/Berlin')).toBe(false)
    expect(isOpenAt(WEEK, new Date(2027, 2, 1, 9))).toBe(true)
    expect(() => isOpenAt(WEEK, at(1, '10:00'), 'Moon/Base')).toThrow(RangeError)
  })

  it('is closed for what cannot be read', () => {
    const broken = { MO: [{ from: '9', to: '17:00' }, null, { from: '09:00' }], TU: 'always' }
    expect(open(broken as unknown as WeekHoursValue, 1, '10:00')).toBe(false)
    expect(open(broken as unknown as WeekHoursValue, 2, '10:00')).toBe(false)
    expect(isOpenAt(null, at(1, '10:00'), 'UTC')).toBe(false)
    expect(isOpenAt(WEEK, new Date(Number.NaN), 'UTC')).toBe(false)
  })
})

describe('writeHours', () => {
  const write = (hours: WeekHoursValue, locale = 'en-GB') =>
    // Some versions of the languages write a narrow space before PM.
    writeHours(hours, { locale }).replace(/\s/g, ' ')

  it('joins equal days that follow each other', () => {
    expect(write({ ...WEEK, SA: [span('10:00', '14:00')] })).toBe(
      'Mon to Fri 9:00 to 17:00, Sat 10:00 to 14:00, Sun closed',
    )
    expect(write(WEEK)).toBe('Mon to Fri 9:00 to 17:00, Sat and Sun closed')
    expect(write({ ...WEEK, WE: [] })).toBe(
      'Mon and Tue 9:00 to 17:00, Wed closed, Thu and Fri 9:00 to 17:00, Sat and Sun closed',
    )
    expect(write({})).toBe('Mon to Sun closed')
  })

  it('writes breaks, nights and whole days', () => {
    const hours = {
      MO: [span('13:00', '17:00'), span('09:00', '12:00')],
      TU: [span('22:00', '02:00')],
      WE: [span('00:00', '24:00')],
      TH: [span('09:00', '09:00')],
    }
    expect(write(hours)).toBe(
      'Mon 9:00 to 12:00 and 13:00 to 17:00, Tue 22:00 to 2:00, Wed all day, Thu 9:00 to 9:00 the next day, Fri to Sun closed',
    )
  })

  it('follows the language, also in the first day of the week', () => {
    expect(write(WEEK, 'en-US')).toBe('Sun closed, Mon to Fri 9:00 AM to 5:00 PM, Sat closed')
    const words = { to: (a: string, b: string) => `${a} bis ${b}`, closed: 'geschlossen' }
    expect(writeHours(WEEK, { locale: 'de-DE', words })).toBe(
      'Mo bis Fr 9:00 bis 17:00, Sa und So geschlossen',
    )
    expect(write(WEEK, 'not a locale')).toContain('closed')
  })
})
