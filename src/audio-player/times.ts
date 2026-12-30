/** Writes places in a sound the way a language does. */
export function timesIn(locale: string | undefined) {
  const plain = new Intl.NumberFormat(locale, { useGrouping: false })
  const two = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false })
  const unit = (unit: string) =>
    new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay: 'long' })
  const long = { hour: unit('hour'), minute: unit('minute'), second: unit('second') }
  const step = new Intl.NumberFormat(locale, {
    style: 'unit',
    unit: 'second',
    unitDisplay: 'narrow',
    signDisplay: 'always',
  })
  const parts = (seconds: number) => {
    // A hundredth more, because a sound is held that much before its end.
    const all = Math.max(0, Math.floor(seconds + 0.011))
    return [Math.floor(all / 3600), Math.floor(all / 60) % 60, all % 60] as const
  }
  return {
    /** "3:05" or "1:02:03". With hours if `longest` has them, so that the width stays the same. */
    clock(seconds: number, longest = seconds): string {
      const [hours, minutes, rest] = parts(seconds)
      return longest >= 3600
        ? [plain.format(hours), two.format(minutes), two.format(rest)].join(':')
        : [plain.format(minutes), two.format(rest)].join(':')
    },
    /** "3 minutes 5 seconds", for reading out. */
    words(seconds: number): string {
      const [hours, minutes, rest] = parts(seconds)
      const said = [
        hours > 0 && long.hour.format(hours),
        minutes > 0 && long.minute.format(minutes),
        rest > 0 && long.second.format(rest),
      ].filter(Boolean)
      return said.join(' ') || long.second.format(0)
    },
    /** "+10s" */
    step: (seconds: number) => step.format(seconds),
    speed: (speed: number) => `${plain.format(speed)}×`,
  }
}
