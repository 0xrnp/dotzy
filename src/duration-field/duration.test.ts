import { describe, expect, it } from 'vitest'
import { type DurationUnit, readDuration, writeDuration } from '.'
import { stepBy } from './duration'

const HOUR = 3600
const en = { locale: 'en-GB' }
const LOCALES =
  'en-GB en-US en-IN de fr es pt it nl sv da nb fi pl cs sk ru uk bg ro hu el tr ar ar-EG he fa hi bn mr ta te gu ur th vi id ms fil sw ja zh zh-TW ko lv lt et sl hr sr eu cy ga ca'.split(
    ' ',
  )

describe('readDuration', () => {
  it.each([
    ['1h 30m', 1.5 * HOUR],
    ['1h30', 1.5 * HOUR],
    ['90', 1.5 * HOUR],
    [' 1:30 ', 1.5 * HOUR],
    ['1.5h', 1.5 * HOUR],
    ['1,5 h', 1.5 * HOUR],
    ['.5h', HOUR / 2],
    ['1 hour and 30 minutes', 1.5 * HOUR],
    ['1 HR, 30 Mins.', 1.5 * HOUR],
    ['30m 1h', 1.5 * HOUR],
    ['1h,30m', 1.5 * HOUR],
    ['0:45', 0.75 * HOUR],
    ['1:00:00', HOUR],
    ['1d 4', 28 * HOUR],
    ['1,500m', 25 * HOUR],
    ['0', 0],
    ['90s', 120],
    ['1.33h', 80 * 60],
  ])('understands %s', (text, seconds) => {
    expect(readDuration(text, en)).toBe(seconds)
  })

  it.each([
    '',
    ' ',
    'h',
    'soon',
    '1x',
    '1h 2h',
    '1 2',
    '-5m',
    '1:75',
    '1:2:3:4',
    '1.2.3h',
    '1h 30m x',
    '30s 5',
    '9'.repeat(30),
    '1h '.repeat(5000),
  ])('does not guess what %s means', (text) => {
    expect(readDuration(text, en)).toBeNull()
  })

  it('counts a bare number as asked, and minutes or the smallest unit without it', () => {
    expect(readDuration('2', { ...en, bareUnit: 'hours' })).toBe(2 * HOUR)
    expect(readDuration('2', { ...en, units: ['days', 'hours'] })).toBe(2 * HOUR)
    expect(readDuration('2', { ...en, units: ['hours', 'minutes', 'seconds'] })).toBe(120)
  })

  it('reads a clock without hours as minutes and seconds', () => {
    expect(readDuration('1:30', { ...en, units: ['minutes', 'seconds'] })).toBe(90)
  })

  it('takes the signs of the language', () => {
    expect(readDuration('1.500 Min', { locale: 'de' })).toBe(1500 * 60)
    expect(readDuration('1,5 Std', { locale: 'de' })).toBe(1.5 * HOUR)
    expect(readDuration('2 hours', { locale: 'de' })).toBe(2 * HOUR)
    expect(readDuration('۱:۳۰', { locale: 'fa' })).toBe(1.5 * HOUR)
    expect(readDuration('2h', { locale: 'not a locale' })).toBe(2 * HOUR)
  })
})

describe('writeDuration', () => {
  it('leaves out what is not there, but never says nothing', () => {
    const write = (seconds: number, units?: DurationUnit[]) =>
      writeDuration(seconds, { ...en, units })
    expect(write(1.5 * HOUR)).toBe('1h 30m')
    expect(write(2 * HOUR)).toBe('2h')
    expect(write(0)).toBe('0m')
    expect(write(50 * HOUR)).toBe('50h')
    expect(write(50 * HOUR, ['minutes', 'days', 'hours'])).toBe('2d 2h')
    // It has no seconds to show, and does not hide that there are some.
    expect(write(90)).toBe('1.5m')
    expect(write(2 * HOUR - 0.001)).toBe('2h')
    expect(write(Number.NaN)).toBe('')
    expect(writeDuration(1.5 * HOUR, { ...en, display: 'long' })).toBe('1 hour, 30 minutes')
  })

  it.each(LOCALES)('is read back the same in %s', (locale) => {
    const units = ['days', 'hours', 'minutes', 'seconds'] as const
    for (const display of ['narrow', 'short', 'long'] as const)
      for (const seconds of [0, 1, 2, 45, 60, 120, 5400, 7200, 86_400, 176_461, 1_000_000]) {
        const text = writeDuration(seconds, { locale, display, units })
        expect([display, text, readDuration(text, { locale, units })]).toEqual([
          display,
          text,
          seconds,
        ])
      }
  })

  it.each(LOCALES)('writes what Intl.DurationFormat writes in %s', (locale) => {
    // Newer than the types of this project.
    const { DurationFormat } = Intl as typeof Intl & {
      DurationFormat?: new (
        locale: string,
        options: { style: string },
      ) => { format: (duration: { hours: number; minutes: number }) => string }
    }
    if (!DurationFormat) return
    for (const style of ['narrow', 'short', 'long'] as const) {
      const theirs = new DurationFormat(locale, { style })
      expect(writeDuration(5400, { locale, display: style })).toBe(
        theirs.format({ hours: 1, minutes: 30 }),
      )
    }
  })
})

describe('stepBy', () => {
  it('goes along the steps and stays within the limits', () => {
    const limits = { min: 600, max: 7000, step: 900 }
    expect(stepBy(600, 'minutes', 1, limits)).toBe(1500)
    expect(stepBy(700, 'minutes', 1, limits)).toBe(1500)
    expect(stepBy(1600, 'minutes', -1, limits)).toBe(1500)
    expect(stepBy(1500, 'hours', 1, limits)).toBe(5100)
    expect(stepBy(6000, 'hours', 1, limits)).toBe(6900)
    expect(stepBy(600, 'hours', -1, limits)).toBe(600)
    expect(stepBy(30, 'minutes', -1, {})).toBe(0)
  })
})
