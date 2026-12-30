import { describe, expect, it } from 'vitest'
import { toIsoDay } from '../date-picker/dates'
import { nextDates, type Recurrence, toRRule } from '.'

const local = (day: string) => new Date(`${day}T00:00`)
/** The dates from the start of the rule on, or from another day. */
const dates = (rule: Recurrence, count: number, from = rule.start) =>
  nextDates(rule, local(from), count).map(toIsoDay)

describe('nextDates', () => {
  it('finds every second Tuesday until June', () => {
    const rule: Recurrence = {
      start: '2027-05-01',
      every: 2,
      unit: 'week',
      weekdays: ['TU'],
      end: { until: '2027-06-08' },
    }
    // Weeks are counted from that of the start, whose Tuesday was before it.
    expect(dates(rule, 9)).toEqual(['2027-05-11', '2027-05-25', '2027-06-08'])
    expect(toRRule(rule)).toBe('FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;UNTIL=20270608')
  })

  // The example of RFC 5545, 3.3.10, for what WKST changes.
  it.each([
    ['MO', ['1997-08-05', '1997-08-10', '1997-08-19', '1997-08-24'], ''],
    ['SU', ['1997-08-05', '1997-08-17', '1997-08-19', '1997-08-31'], 'WKST=SU;'],
  ] as const)('counts every second week from one that begins on %s', (weekStart, found, text) => {
    const rule: Recurrence = {
      start: '1997-08-05',
      every: 2,
      unit: 'week',
      weekdays: ['SU', 'TU'],
      weekStart,
      end: { times: 4 },
    }
    expect(dates(rule, 9)).toEqual(found)
    const order = weekStart === 'SU' ? 'SU,TU' : 'TU,SU'
    expect(toRRule(rule)).toBe(`FREQ=WEEKLY;INTERVAL=2;${text}BYDAY=${order};COUNT=4`)
  })

  it('leaves out months without the 31st, and does not count them', () => {
    const rule: Recurrence = { start: '2027-01-31', every: 1, unit: 'month', end: { times: 3 } }
    expect(dates(rule, 9)).toEqual(['2027-01-31', '2027-03-31', '2027-05-31'])
    expect(toRRule(rule)).toBe('FREQ=MONTHLY;BYMONTHDAY=31;COUNT=3')
  })

  it('leaves out years without 29 February, also 2100', () => {
    const rule: Recurrence = { start: '2092-02-29', every: 1, unit: 'year' }
    expect(dates(rule, 3)).toEqual(['2092-02-29', '2096-02-29', '2104-02-29'])
    expect(toRRule(rule)).toBe('FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=29')
  })

  it('knows the last day, the last Friday and the second Tuesday', () => {
    const month = (on: Recurrence['on']): Recurrence => ({
      start: '2028-01-01',
      every: 1,
      unit: 'month',
      on,
    })
    expect(dates(month({ day: -1 }), 3)).toEqual(['2028-01-31', '2028-02-29', '2028-03-31'])
    const friday = month({ nth: -1, weekday: 'FR' })
    expect(dates(friday, 4)).toEqual(['2028-01-28', '2028-02-25', '2028-03-31', '2028-04-28'])
    expect(toRRule(friday)).toBe('FREQ=MONTHLY;BYDAY=-1FR')
    const tuesday: Recurrence = { ...month({ nth: 2, weekday: 'TU' }), unit: 'year', month: 11 }
    expect(dates(tuesday, 2)).toEqual(['2028-11-14', '2029-11-13'])
    expect(toRRule(tuesday)).toBe('FREQ=YEARLY;BYMONTH=11;BYDAY=2TU')
  })

  it('goes on from any day without losing the count', () => {
    const daily: Recurrence = { start: '2027-03-27', every: 3, unit: 'day', end: { times: 4 } }
    expect(dates(daily, 9, '2027-03-31')).toEqual(['2027-04-02', '2027-04-05'])
    expect(dates(daily, 9, '2027-04-06')).toEqual([])
    expect(dates(daily, 1, '2020-01-01')).toEqual(['2027-03-27'])
    const weekly: Recurrence = { start: '2001-01-02', every: 2, unit: 'week' }
    expect(dates(weekly, 1, '2027-03-01')).toEqual(['2027-03-09'])
  })

  it('gives midnight in local time, whatever the time of the day it is asked for', () => {
    const rule: Recurrence = { start: '2027-03-28', every: 1, unit: 'day' }
    const [first] = nextDates(rule, new Date(2027, 2, 28, 23, 59), 1)
    expect(first).toEqual(new Date(2027, 2, 28))
  })

  it.each<Recurrence>([
    { start: '2027-01-01', every: 1, unit: 'year', month: 2, on: { day: 30 } },
    { start: '2027-02-28', every: 12, unit: 'month', on: { day: 31 } },
    { start: '2025-02-01', every: 4, unit: 'year', on: { day: 29 } },
    { start: '2027-01-01', every: 1, unit: 'week', weekdays: [] },
    { start: '2027-01-01', every: 1, unit: 'week', weekdays: [], end: { times: 3 } },
    { start: '2027-01-02', every: 1, unit: 'day', end: { until: '2027-01-01' } },
  ])('ends for a rule that never happens: %o', (rule) => {
    const before = performance.now()
    expect(dates(rule, Number.POSITIVE_INFINITY)).toEqual([])
    expect(performance.now() - before).toBeLessThan(1000)
  })

  it('ends for a step too large to count', () => {
    const every = Number.MAX_SAFE_INTEGER
    for (const unit of ['day', 'week', 'month', 'year'] as const)
      expect(dates({ start: '2027-01-01', every, unit }, 5)).toEqual(['2027-01-01'])
  })

  it('takes wrong data for what can be understood of it', () => {
    const wrong = (rule: object) => rule as Recurrence
    expect(nextDates(null, new Date(), 3)).toEqual([])
    expect(toRRule(undefined)).toBe('')
    for (const start of ['2027-02-30', 'soon', '', null, 5])
      expect(toRRule(wrong({ start, every: 1, unit: 'day' }))).toBe('')
    expect(toRRule(wrong({ start: '2027-01-01', every: 1, unit: 'hour' }))).toBe('')
    const odd = { start: '2027-01-05', every: Number.NaN, unit: 'month', on: 'x', end: 'never' }
    expect(toRRule(wrong(odd))).toBe('FREQ=MONTHLY;BYMONTHDAY=5')
    const odder = { ...odd, on: { nth: 9, weekday: 'XX' }, end: { times: -2 } }
    expect(toRRule(wrong(odder))).toBe('FREQ=MONTHLY;BYMONTHDAY=5')
    const rule = wrong({ start: '2027-01-05', every: 1, unit: 'day' })
    expect(nextDates(rule, new Date(Number.NaN), 3)).toEqual([])
    expect(nextDates(rule, new Date(2027, 0, 5), Number.NaN)).toEqual([])
  })
})
